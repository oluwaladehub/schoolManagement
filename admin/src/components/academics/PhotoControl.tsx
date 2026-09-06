import { Camera } from 'lucide-react'
import { useState } from 'react'
import { photoAccept, uploadPhoto, type PhotoKind } from '../../../../shared/photos'
import { client } from '@/lib/school-api'
import { usePhotos } from '@/lib/use-photos'
import { useAction } from '@/lib/use-action'
import { Button } from '@/components/ui/button'

export function Portrait({ url, name }: { url?: string; name: string }) {
  return url ? <img className="person-portrait" src={url} alt={`${name}'s picture`} /> : <span className="person-portrait portrait-placeholder" aria-label="No picture"><Camera size={20} aria-hidden="true" /></span>
}

export function PhotoControl({ kind, id, name }: { kind: PhotoKind; id: string; name: string }) {
  const { photos, error, loaded } = usePhotos(kind, [id])
  const photo = photos[0]
  const action = useAction()
  const [file, setFile] = useState<File | null>(null)
  return <section className="photo-control" aria-label={`${name}'s picture`}>
    <Portrait url={photo?.url} name={name} />
    <div><strong>{kind === 'student' ? 'Student' : 'Staff'} picture (optional)</strong><p>JPEG, PNG or WebP · Up to 5 MB. Shared with admin and secretary.</p>
      <label className="photo-file-label"><Camera size={18} aria-hidden="true" /> {photo?.path ? 'Choose replacement picture' : 'Choose picture'}<input type="file" accept={photoAccept} disabled={action.busy || !loaded} onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
      <Button type="button" disabled={!file || !loaded || action.busy} onClick={() => void action.run(async () => { await uploadPhoto(client(), kind, id, file!, photo?.path ?? null); setFile(null); return 'Picture saved. Admin and secretary can now see it.' })}>{action.busy ? 'Uploading…' : 'Save picture'}</Button>
      {error && <p role="alert" className="students-error">Pictures could not load: {error}</p>}<p role="status">{action.notice}</p>
    </div>
  </section>
}
