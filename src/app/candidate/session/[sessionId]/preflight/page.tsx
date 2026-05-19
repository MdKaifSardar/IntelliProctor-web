import PreflightClient from "./PreflightClient";

interface PreflightPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function PreflightPage({ params }: PreflightPageProps) {
  const { sessionId } = await params;

  return <PreflightClient sessionId={sessionId} />;
}
