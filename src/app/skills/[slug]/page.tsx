import type { Metadata } from "next";
import FlexibleContentDetail, { getFlexibleContentMetadata } from "@/components/FlexibleContentDetail";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return getFlexibleContentMetadata("skill", slug);
}

export default function SkillDetailPage({ params }: Props) {
  return <FlexibleContentDetail contentType="skill" params={params} />;
}
