const part = encodeURIComponent

/** A link that opens one file in its system. */
export const fileLink = (systemId: string, path: string): string => `/system/${systemId}?open=${part(path)}`
export const systemLink = (systemId: string): string => `/system/${systemId}`
export const subSystemLink = (systemId: string, subSystemId: string, tab = ''): string => `/system/${systemId}/sub/${part(subSystemId)}${tab && `/${tab}`}`
export const agentLink = (systemId: string, agentId: string): string => `/agent/${systemId}/${part(agentId)}`
/** A job's page. It goes by the system's id on the server, since a job can be for a system that isn't on this computer. */
export const jobLink = (system: string, jobId: string): string => `/operations/jobs/${part(system)}/${part(jobId)}`
/** Every run of one job. */
export const jobRunsLink = (system: string, jobId: string): string => `/operations?system=${part(system)}&job=${part(jobId)}`
export const personLink = (login: string): string => `/people/${part(login)}`
export const mapLink = (systemId: string, subSystemId?: string): string => `/map/${systemId}${subSystemId ? `?show=${part(subSystemId)}` : ''}`
const inSystem = (systemId: string, path: string): string => `${systemId}/${path.split('/').map(part).join('/')}`
export const breakthroughLink = (systemId: string, path: string): string => `/planning/breakthrough/${inSystem(systemId, path)}`
export const projectLink = (systemId: string, path: string, tab = ''): string => `/planning/project/${inSystem(systemId, path)}${tab && `?tab=${tab}`}`
