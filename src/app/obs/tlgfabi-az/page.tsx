import { AzObsPage } from "@/components/obs/az-challenge/AzObsPage";

export const dynamic = "force-dynamic";

/** TLG Fabi's A-Z challenge overlay (gold theme). His rank overlay is at /obs/tlgfabi. Query options: see AzObsPage. */
export default function TlgFabiAzObsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	return <AzObsPage slug="tlgfabi" searchParams={searchParams} />;
}
