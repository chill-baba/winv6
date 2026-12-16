import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-session";
import { adminConfig } from "@/modules/admin/admin.config";

export async function POST(request: NextRequest) {
  const auth = await getAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!adminConfig.storage.enabled) {
    return NextResponse.json(
      { error: "Storage is disabled in admin.config.ts" },
      { status: 400 }
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file upload" }, { status: 400 });
  }

  const maxBytes = adminConfig.storage.maxFileSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: `File exceeds ${adminConfig.storage.maxFileSizeMB}MB limit` },
      { status: 400 }
    );
  }

  if (
    adminConfig.storage.acceptedTypes.length > 0 &&
    !adminConfig.storage.acceptedTypes.includes(file.type)
  ) {
    return NextResponse.json(
      { error: `Unsupported file type: ${file.type}` },
      { status: 400 }
    );
  }

  const ext = file.name.split(".").pop() || "bin";
  const safeName = file.name
    .replace(/\.[^/.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .slice(0, 40);
  const path = `uploads/${Date.now()}-${safeName}.${ext}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await auth.session.supabase.storage
    .from(adminConfig.storage.bucket)
    .upload(path, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  const { data } = auth.session.supabase.storage
    .from(adminConfig.storage.bucket)
    .getPublicUrl(path);

  return NextResponse.json({ publicUrl: data.publicUrl, path });
}
