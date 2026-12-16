import { DynamicPageEditor } from "@/modules/dynamic-pages/components/DynamicPageEditor";

export const dynamic = "force-dynamic";

export default async function AdminEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const { slug } = await searchParams;

  return <DynamicPageEditor initialSlug={slug} />;
}
