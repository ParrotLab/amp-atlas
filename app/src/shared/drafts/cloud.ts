/** Work a person asked Claude to do in the cloud. `branch` is set once Atlas has found it. */
export interface CloudWork { id: string; branch?: string }

export interface FoundWork { id: string; branch: string; folder: string }
