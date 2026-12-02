import type { Metadata } from "next";
import FlexibleContentDetail, { getFlexibleContentMetadata } from "@/components/FlexibleContentDetail";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return getFlexibleContentMetadata("certificate", slug);
}

export default function CertificateDetailPage({ params }: Props) {
  return <FlexibleContentDetail contentType="certificate" params={params} />;
}
