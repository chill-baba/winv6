import type { AdminConfig } from "./types";

/**
 * Centralized Admin Panel Configuration.
 *
 * Adapt this single file to use the Admin Panel with any website
 * (blogs, portfolios, e-commerce, SaaS, landing pages) without
 * modifying core UI or Supabase logic.
 */
export const adminConfig: AdminConfig = {
  siteName: "Plug-and-Play Admin",
  brandSubtitle: "Supabase CMS & Data",

  storage: {
    enabled: true,
    bucket: "admin-media",
    maxFileSizeMB: 5,
    acceptedTypes: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"],
  },

  auditLogs: {
    enabled: true,
    table: "admin_audit_logs",
  },

  iframePreview: {
    enabled: true,
    defaultUrl: "/",
    presets: [
      {
        label: "Local Site (/)",
        url: "/",
        description: "Preview the public storefront/homepage in this app",
      },
      {
        label: "Production URL",
        url:
          process.env.NEXT_PUBLIC_SITE_URL ||
          (process.env.NEXT_PUBLIC_VERCEL_URL
            ? `https://${process.env.NEXT_PUBLIC_VERCEL_URL}`
            : "http://localhost:3000"),
        description: "Configured NEXT_PUBLIC_SITE_URL or Vercel URL",
      },
    ],
  },

  tables: [
    {
      name: "items",
      label: "Items & Posts",
      singularLabel: "Item",
      description: "Manage blog posts, portfolio entries, products, or announcements.",
      primaryKey: "id",
      searchFields: ["title", "slug", "category", "content"],
      statusField: "status",
      categoryField: "category",
      defaultSort: { column: "created_at", ascending: false },
      columns: [
        {
          key: "title",
          label: "Title",
          type: "text",
          showInTable: true,
          editable: true,
          sortable: true,
          required: true,
          placeholder: "e.g. Getting Started with Next.js",
        },
        {
          key: "slug",
          label: "Slug",
          type: "slug",
          showInTable: true,
          editable: true,
          sortable: true,
          required: true,
          slugFrom: "title",
          placeholder: "getting-started-with-nextjs",
          helperText: "URL-friendly identifier used by getItemBySlug()",
        },
        {
          key: "category",
          label: "Category",
          type: "select",
          showInTable: true,
          editable: true,
          sortable: true,
          required: true,
          defaultValue: "general",
          options: [
            { label: "General", value: "general", badgeTone: "neutral" },
            { label: "Announcement", value: "announcement", badgeTone: "info" },
            { label: "Guide", value: "guide", badgeTone: "success" },
            { label: "Product", value: "product", badgeTone: "warning" },
          ],
        },
        {
          key: "status",
          label: "Status",
          type: "select",
          showInTable: true,
          editable: true,
          sortable: true,
          required: true,
          defaultValue: "draft",
          options: [
            { label: "Draft", value: "draft", badgeTone: "warning" },
            { label: "Published", value: "published", badgeTone: "success" },
            { label: "Archived", value: "archived", badgeTone: "neutral" },
          ],
        },
        {
          key: "cover_image",
          label: "Cover Image",
          type: "image",
          showInTable: false,
          editable: true,
          placeholder: "https://...",
          helperText: "Upload to Supabase Storage or paste an image URL",
        },
        {
          key: "content",
          label: "Content (Markdown)",
          type: "markdown",
          showInTable: false,
          editable: true,
          defaultValue: "",
          placeholder: "Write Markdown content here...",
        },
        {
          key: "metadata",
          label: "Metadata (JSONB)",
          type: "json",
          showInTable: false,
          editable: true,
          defaultValue: {},
          helperText: "Arbitrary key-value pairs (author, tags, price, seo, etc.)",
        },
        {
          key: "sort_order",
          label: "Order",
          type: "number",
          showInTable: true,
          editable: true,
          sortable: true,
          defaultValue: 0,
        },
        {
          key: "updated_at",
          label: "Updated",
          type: "date",
          showInTable: true,
          editable: false,
          sortable: true,
        },
      ],
    },
    {
      name: "site_content",
      label: "Site Content",
      singularLabel: "Section",
      description: "Editable copy blocks, hero banners, and landing page sections.",
      primaryKey: "id",
      searchFields: ["section_key", "title", "content"],
      statusField: "status",
      defaultSort: { column: "section_key", ascending: true },
      columns: [
        {
          key: "section_key",
          label: "Section Key",
          type: "slug",
          showInTable: true,
          editable: true,
          sortable: true,
          required: true,
          slugFrom: "title",
          placeholder: "hero",
          helperText: "Unique key used to fetch this section (e.g. 'hero', 'footer')",
        },
        {
          key: "title",
          label: "Title",
          type: "text",
          showInTable: true,
          editable: true,
          sortable: true,
          required: true,
          placeholder: "Hero Headline",
        },
        {
          key: "status",
          label: "Status",
          type: "select",
          showInTable: true,
          editable: true,
          sortable: true,
          required: true,
          defaultValue: "published",
          options: [
            { label: "Draft", value: "draft", badgeTone: "warning" },
            { label: "Published", value: "published", badgeTone: "success" },
            { label: "Archived", value: "archived", badgeTone: "neutral" },
          ],
        },
        {
          key: "content",
          label: "Body Copy (Markdown)",
          type: "markdown",
          showInTable: false,
          editable: true,
          defaultValue: "",
          placeholder: "Section copy...",
        },
        {
          key: "metadata",
          label: "Metadata (JSONB)",
          type: "json",
          showInTable: false,
          editable: true,
          defaultValue: {},
          helperText: "e.g. ctaLabel, ctaHref, badgeText",
        },
        {
          key: "updated_at",
          label: "Updated",
          type: "date",
          showInTable: true,
          editable: false,
          sortable: true,
        },
      ],
    },
  ],
};
