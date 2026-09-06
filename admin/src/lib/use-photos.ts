import { useEffect, useState } from 'react'
import { loadPhotos, type Photo, type PhotoKind } from '../../../shared/photos'
import { client, message } from './school-api'
import { useSchool } from './school-state'

export function usePhotos(kind: PhotoKind, ids: string[]) {
  const { revision } = useSchool()
  const key = ids.join(',')
  const [state, setState] = useState<{ key: string; kind: PhotoKind; photos: Photo[]; error: string }>({ key: '', kind, photos: [], error: '' })
  useEffect(() => {
    let alive = true
    void loadPhotos(client(), kind, key ? key.split(',') : []).then(photos => {
      if (alive) setState({ key, kind, photos, error: '' })
    }).catch(error => { if (alive) setState({ key, kind, photos: [], error: message(error) }) })
    return () => { alive = false }
  }, [kind, key, revision])
  const current = state.key === key && state.kind === kind
  return { photos: current ? state.photos : [], error: current ? state.error : '', loaded: current && !state.error }
}
