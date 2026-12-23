import { useCompanyNow } from '../hooks/useCompany'

/** Where the draft is on GitHub, for the managers and admins who work there too. */
export default function GitHubLink({ url }: { url: string | undefined }) {
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  return url && role !== 'user' ? <a className="quiet-link push" href={url} target="_blank" rel="noreferrer">View on GitHub ↗</a> : null
}
