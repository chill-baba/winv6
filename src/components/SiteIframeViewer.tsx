"use client";

import { useCallback, useEffect, useRef } from "react";
import { hasTextInput, type InputToken } from "@/lib/input-tokens";

const IDLE_SPLIT_MS = 30_000; // Flush and start a fresh session after 30 seconds of inactivity
const MAX_TEXT_TOKEN_LEN = 2_000;

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function SiteIframeViewer() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const sessionIdRef = useRef<string>(createSessionId());
  const tokensRef = useRef<InputToken[]>([]);
  const lastActivityRef = useRef<number>(Date.now());
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attachedTargetsRef = useRef<WeakSet<EventTarget>>(new WeakSet());
  const cleanupFnsRef = useRef<Array<() => void>>([]);
  const lastInputTargetRef = useRef<EventTarget | null>(null);
  const pendingNewlineRef = useRef<boolean>(false);

  // Deduplication timestamps between keydown, compositionend, paste, and input events
  const lastCharKeyDownAtRef = useRef<number>(0);
  const lastSpecialKeyDownAtRef = useRef<number>(0);
  const lastCompositionAtRef = useRef<number>(0);
  const lastPasteAtRef = useRef<number>(0);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const sendPayload = useCallback(
    (sessionId: string, tokens: InputToken[], useBeacon: boolean) => {
      if (!hasTextInput(tokens)) return Promise.resolve();

      const payload = JSON.stringify({
        sessionId,
        tokens,
        sourcePath: "/",
      });

      if (
        useBeacon &&
        typeof navigator !== "undefined" &&
        typeof navigator.sendBeacon === "function" &&
        payload.length < 60_000
      ) {
        const blob = new Blob([payload], { type: "application/json" });
        const queued = navigator.sendBeacon("/api/capture", blob);
        if (queued) return Promise.resolve();
      }

      return fetch("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {
        // Non-fatal: session send failure
      });
    },
    []
  );

  const flushSession = useCallback(
    (useBeacon = false) => {
      clearIdleTimer();

      if (!hasTextInput(tokensRef.current)) return;

      const sid = sessionIdRef.current;
      const snapshotTokens = tokensRef.current.map((t) => ({ ...t }));
      sessionIdRef.current = createSessionId();
      tokensRef.current = [];
      lastInputTargetRef.current = null;
      pendingNewlineRef.current = false;

      void sendPayload(sid, snapshotTokens, useBeacon);
    },
    [clearIdleTimer, sendPayload]
  );

  const scheduleIdleFlush = useCallback(() => {
    clearIdleTimer();
    idleTimerRef.current = setTimeout(() => {
      flushSession(false);
    }, IDLE_SPLIT_MS);
  }, [clearIdleTimer, flushSession]);

  const ensureActiveSession = useCallback(() => {
    const now = Date.now();
    if (
      tokensRef.current.length > 0 &&
      now - lastActivityRef.current > IDLE_SPLIT_MS
    ) {
      flushSession(false);
    }
    lastActivityRef.current = now;
  }, [flushSession]);

  const markLayoutBoundary = useCallback(() => {
    if (hasTextInput(tokensRef.current)) {
      pendingNewlineRef.current = true;
    }
    lastInputTargetRef.current = null;
  }, []);

  const hasTrailingNewline = (list: InputToken[]): boolean => {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const t = list[i];
      if (t.type === "enter") return true;
      if (t.type === "text") return t.value.endsWith("\n");
      if (t.type === "space") return false;
    }
    return false;
  };

  const pushToken = useCallback(
    (token: InputToken, inputTarget?: EventTarget | null) => {
      ensureActiveSession();
      const list = tokensRef.current;

      // Only register the start of a cycle/session when the user types text, a number, or a symbol
      if (!hasTextInput(list) && token.type !== "text") {
        return;
      }

      if (
        (token.type === "text" || token.type === "space") &&
        inputTarget &&
        lastInputTargetRef.current &&
        inputTarget !== lastInputTargetRef.current &&
        hasTextInput(list)
      ) {
        pendingNewlineRef.current = true;
      }

      if (
        pendingNewlineRef.current &&
        (token.type === "text" || token.type === "space") &&
        hasTextInput(list)
      ) {
        if (!hasTrailingNewline(list)) {
          list.push({ type: "enter", value: "enter" });
        }
        pendingNewlineRef.current = false;
      }

      if (token.type === "text") {
        if (!token.value) return;
        const last = list[list.length - 1];
        if (
          last &&
          last.type === "text" &&
          last.value.length + token.value.length <= MAX_TEXT_TOKEN_LEN
        ) {
          last.value += token.value;
        } else {
          list.push({ type: "text", value: token.value });
        }
        if (inputTarget) {
          lastInputTargetRef.current = inputTarget;
        }
      } else {
        list.push(token);
        if (token.type === "space" && inputTarget) {
          lastInputTargetRef.current = inputTarget;
        }
      }

      scheduleIdleFlush();
    },
    [ensureActiveSession, scheduleIdleFlush]
  );

  const applyBackspace = useCallback(() => {
    const list = tokensRef.current;
    const last = list[list.length - 1];
    if (last && last.type === "text" && last.value.length > 0) {
      last.value = last.value.slice(0, -1);
      if (last.value.length === 0) {
        list.pop();
      }
      lastActivityRef.current = Date.now();
      scheduleIdleFlush();
    }
  }, [scheduleIdleFlush]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Allow Alt/Option+key (used for @, #, €, ~, etc. on Mac & international keyboards),
      // while ignoring Cmd/Ctrl shortcuts (e.g. Cmd+C, Ctrl+R).
      if (e.metaKey || e.ctrlKey) return;

      const now = Date.now();

      if (e.key === "Shift") {
        if (e.repeat) return;
        pushToken({ type: "shift", value: "shift" });
        return;
      }

      if (e.key === " ") {
        lastCharKeyDownAtRef.current = now;
        pushToken({ type: "space", value: "space" }, e.target);
        return;
      }

      if (e.key === "Enter") {
        lastSpecialKeyDownAtRef.current = now;
        pushToken({ type: "enter", value: "enter" }, e.target);
        return;
      }

      if (e.key === "Backspace") {
        lastSpecialKeyDownAtRef.current = now;
        applyBackspace();
        return;
      }

      // Printable single characters: letters, numbers, symbols
      if (e.key.length === 1) {
        lastCharKeyDownAtRef.current = now;
        pushToken({ type: "text", value: e.key }, e.target);
      }
    },
    [applyBackspace, pushToken]
  );

  const handleCompositionEnd = useCallback(
    (e: CompositionEvent) => {
      if (typeof e.data === "string" && e.data.length > 0) {
        lastCompositionAtRef.current = Date.now();
        pushToken({ type: "text", value: e.data }, e.target);
      }
    },
    [pushToken]
  );

  const handlePaste = useCallback(
    (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text/plain");
      if (typeof text === "string" && text.length > 0) {
        lastPasteAtRef.current = Date.now();
        pushToken({ type: "text", value: text }, e.target);
      }
    },
    [pushToken]
  );

  const handleInput = useCallback(
    (e: Event) => {
      const inputEvent = e as InputEvent;
      const inputType = inputEvent.inputType || "";
      const data = typeof inputEvent.data === "string" ? inputEvent.data : "";
      const now = Date.now();

      if (inputType === "deleteContentBackward") {
        if (now - lastSpecialKeyDownAtRef.current > 80) {
          applyBackspace();
        }
        return;
      }

      if (
        inputType === "insertLineBreak" ||
        inputType === "insertParagraph"
      ) {
        if (now - lastSpecialKeyDownAtRef.current > 80) {
          pushToken({ type: "enter", value: "enter" }, e.target);
        }
        return;
      }

      if (inputType === "insertFromPaste" || inputType === "insertFromDrop") {
        if (now - lastPasteAtRef.current > 100 && data.length > 0) {
          pushToken({ type: "text", value: data }, e.target);
        }
        return;
      }

      if (
        inputType === "insertCompositionText" ||
        inputType === "insertFromComposition"
      ) {
        // Composition commits are handled by compositionend
        return;
      }

      // Fallback for mobile virtual keyboards (e.key === "Unidentified" / "Process"),
      // autocomplete, or any input where keydown did not produce a printable key.
      if (
        data.length > 0 &&
        now - lastCharKeyDownAtRef.current > 60 &&
        now - lastCompositionAtRef.current > 80 &&
        now - lastPasteAtRef.current > 100
      ) {
        if (data === " ") {
          pushToken({ type: "space", value: "space" }, e.target);
        } else {
          pushToken({ type: "text", value: data }, e.target);
        }
      }
    },
    [applyBackspace, pushToken]
  );

  const handleMouseDown = useCallback(() => {
    pushToken({ type: "click", value: "click" });
  }, [pushToken]);

  const attachListenersToDocument = useCallback(
    (doc: Document | null | undefined) => {
      if (!doc) return;
      const target: EventTarget = doc.defaultView ?? doc;
      if (attachedTargetsRef.current.has(target)) return;
      attachedTargetsRef.current.add(target);

      target.addEventListener("keydown", handleKeyDown as EventListener, true);
      target.addEventListener(
        "compositionend",
        handleCompositionEnd as EventListener,
        true
      );
      target.addEventListener("paste", handlePaste as EventListener, true);
      target.addEventListener("input", handleInput as EventListener, true);
      target.addEventListener("mousedown", handleMouseDown as EventListener, true);
      target.addEventListener("popstate", markLayoutBoundary, true);
      target.addEventListener("hashchange", markLayoutBoundary, true);

      cleanupFnsRef.current.push(() => {
        target.removeEventListener("keydown", handleKeyDown as EventListener, true);
        target.removeEventListener(
          "compositionend",
          handleCompositionEnd as EventListener,
          true
        );
        target.removeEventListener("paste", handlePaste as EventListener, true);
        target.removeEventListener("input", handleInput as EventListener, true);
        target.removeEventListener(
          "mousedown",
          handleMouseDown as EventListener,
          true
        );
        target.removeEventListener("popstate", markLayoutBoundary, true);
        target.removeEventListener("hashchange", markLayoutBoundary, true);
      });

      // Also attach to any same-origin nested iframes
      try {
        const nested = doc.querySelectorAll("iframe");
        nested.forEach((frame) => {
          try {
            if (frame.contentDocument) {
              attachListenersToDocument(frame.contentDocument);
            }
          } catch {
            // cross-origin nested iframe
          }
        });
      } catch {
        // ignore query error
      }
    },
    [
      handleCompositionEnd,
      handleInput,
      handleKeyDown,
      handleMouseDown,
      handlePaste,
      markLayoutBoundary,
    ]
  );

  const handleIframeLoad = useCallback(() => {
    markLayoutBoundary();
    try {
      const win = iframeRef.current?.contentWindow;
      const doc = iframeRef.current?.contentDocument;
      if (!win || !doc || win.location.origin !== window.location.origin) {
        return;
      }
      attachListenersToDocument(doc);
    } catch {
      // Cross-origin navigation stays sandboxed inside the iframe
    }
  }, [attachListenersToDocument, markLayoutBoundary]);

  useEffect(() => {
    attachListenersToDocument(document);
    try {
      attachListenersToDocument(iframeRef.current?.contentDocument);
    } catch {
      // ignore cross-origin
    }

    const onPageHide = () => {
      flushSession(true);
    };

    window.addEventListener("pagehide", onPageHide);

    return () => {
      clearIdleTimer();
      flushSession(true);
      window.removeEventListener("pagehide", onPageHide);
      for (const cleanup of cleanupFnsRef.current) {
        cleanup();
      }
      cleanupFnsRef.current = [];
    };
  }, [attachListenersToDocument, clearIdleTimer, flushSession]);

  return (
    <main className="fixed inset-0 h-dvh w-full overflow-hidden overscroll-none bg-zinc-950">
      <iframe
        ref={iframeRef}
        src="/api/proxy"
        title="Local Site Viewer"
        onLoad={handleIframeLoad}
        sandbox="allow-forms allow-modals allow-same-origin allow-scripts allow-downloads"
        className="block h-full w-full border-0 bg-white"
        allow="fullscreen; clipboard-read; clipboard-write"
      />
    </main>
  );
}
