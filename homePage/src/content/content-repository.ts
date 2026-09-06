import { localContent } from './local-content'
import type { SiteContent } from '@/types/site'

export interface PublicContentRepository { getContent(): Promise<SiteContent> }
export class LocalPublicContentRepository implements PublicContentRepository {
  async getContent() { return localContent }
}
export const publicContentRepository: PublicContentRepository = new LocalPublicContentRepository()
export function getLocalContent() { return localContent }
