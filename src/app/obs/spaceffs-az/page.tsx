import { AzObsPage } from "@/components/obs/az-challenge/AzObsPage";

export const dynamic = "force-dynamic";

/** Spaceffs's A-Z challenge overlay (ice theme). His rank overlay is at /obs/spaceffs. */
export default function SpaceffsAzObsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	return <AzObsPage slug="spaceffs" searchParams={searchParams} />;
}
