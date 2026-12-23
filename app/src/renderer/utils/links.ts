const part = encodeURIComponent

/** A link that opens one file in its system. */
export const fileLink = (systemId: string, path: string): string => `/system/${systemId}?open=${part(path)}`
export const systemLink = (systemId: string): string => `/system/${systemId}`
export const subSystemLink = (systemId: string, subSystemId: string, tab = ''): string => `/system/${systemId}/sub/${part(subSystemId)}${tab && `/${tab}`}`
export const agentLink = (systemId: string, agentId: string): string => `/agent/${systemId}/${part(agentId)}`
export const personLink = (login: string): string => `/people/${part(login)}`
export const mapLink = (systemId: string, subSystemId?: string): string => `/map/${systemId}${subSystemId ? `?show=${part(subSystemId)}` : ''}`
