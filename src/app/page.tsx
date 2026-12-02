import Footer from "@/components/Footer";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import ContactForm from "@/components/ContactForm";
import {
  CertificatesSection,
  EducationSection,
  ExperienceSection,
  ProjectsSection,
  SkillsSection,
} from "@/components/PortfolioSections";
import { Suspense } from "react";
import type { Metadata } from "next";
import { getPublishedAboutPage, getPublicSiteMetadata } from "@/lib/public-data";

async function HomeHero() {
  const result = await getPublishedAboutPage();
  const about = result.status === "ready" ? result.data : null;
  const portrait = about?.media.find((media) =>
    media.id === about.page.cover_media_id && media.media_type === "image" && media.url);

  return (
    <Hero
      profile={about ? {
        name: about.page.title,
        introduction: about.page.summary,
        portraitUrl: portrait?.url ?? null,
      } : null}
    />
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSiteMetadata();
  return {
    title: settings?.site_title ?? "QA/QC Engineer | Precision in Every Detail",
    description: settings?.site_description ??
      "QA/QC Engineer in construction and engineering, focused on quality and compliance.",
  };
}

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <Suspense fallback={<Hero />}><HomeHero /></Suspense>
        <EducationSection />
        <Suspense fallback={<div className="section-loading" aria-hidden="true" />}><ExperienceSection /></Suspense>
        <Suspense fallback={<div className="section-loading" aria-hidden="true" />}><SkillsSection /></Suspense>
        <Suspense fallback={<div className="section-loading" aria-hidden="true" />}><CertificatesSection /></Suspense>
        <Suspense fallback={<div className="section-loading" aria-hidden="true" />}><ProjectsSection /></Suspense>
        <ContactForm />
      </main>
      <Footer />
    </>
  );
}
