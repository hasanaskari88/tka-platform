import GrisanOAuthConsentClient from "./consent-client"

export default async function GrisanOAuthConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string }>
}) {
  const params = await searchParams
  return <GrisanOAuthConsentClient authorizationId={params.authorization_id ?? ""} />
}
