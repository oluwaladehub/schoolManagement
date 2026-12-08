import { isSupabaseConfigured, supabase } from '@/lib/supabase'

export interface PublicGalleryGroup {
  id: string
  title: string
  slug: string
  description: string
  event_date: string | null
  cover_image_url: string | null
}

export interface PublicGalleryPhoto {
  id: string
  group_id: string | null
  title: string
  caption: string
  category: string
  image_url: string
}

export interface PublicGalleryData {
  groups: PublicGalleryGroup[]
  photos: PublicGalleryPhoto[]
  source: 'supabase' | 'mock'
}

export const mockGalleryData: PublicGalleryData = {
  source: 'mock',
  groups: [
    {
      id: '11111111-1111-4111-8111-111111111101',
      title: 'Fishing Day',
      slug: 'fishing-day',
      description: 'Outdoor discovery, nature learning and joyful teamwork by the water during our school excursion.',
      event_date: '2026-10-18',
      cover_image_url: 'https://images.unsplash.com/photo-1594608661623-aa0bd3a69d98?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      title: 'Classroom Moments',
      slug: 'classroom-moments',
      description: 'Curious minds reading, collaborating and building strong foundations every day.',
      event_date: '2026-09-25',
      cover_image_url: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      title: 'Creative Play & Arts',
      slug: 'creative-play-arts',
      description: 'Hands-on discovery, colourful learning materials and early years imagination.',
      event_date: '2026-11-04',
      cover_image_url: 'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=1200&q=85',
    },
  ],
  photos: [
    {
      id: '22222222-2222-4222-8222-222222222201',
      group_id: '11111111-1111-4111-8111-111111111101',
      title: 'Morning excursion smiles',
      caption: 'Primary pupils gathered outdoors ready for Fishing Day activities.',
      category: 'Fishing Day',
      image_url: 'https://images.unsplash.com/photo-1594608661623-aa0bd3a69d98?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222202',
      group_id: '11111111-1111-4111-8111-111111111101',
      title: 'Exploring nature together',
      caption: 'Learning about water habitats and teamwork in small groups.',
      category: 'Fishing Day',
      image_url: 'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222203',
      group_id: '11111111-1111-4111-8111-111111111101',
      title: 'Friendship by the park',
      caption: 'Celebrating our favourite catches and stories from Fishing Day.',
      category: 'Fishing Day',
      image_url: 'https://images.unsplash.com/photo-1472162072942-cd5147eb3902?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222204',
      group_id: '11111111-1111-4111-8111-111111111102',
      title: 'Learning together',
      caption: 'Teacher supporting pupils during an interactive classroom lesson.',
      category: 'Classroom',
      image_url: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222205',
      group_id: '11111111-1111-4111-8111-111111111102',
      title: 'Growing confidence',
      caption: 'Young learners collaborating on numeracy exercises at a table.',
      category: 'Primary',
      image_url: 'https://images.unsplash.com/photo-1588072432836-e10032774350?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222206',
      group_id: '11111111-1111-4111-8111-111111111102',
      title: 'A culture of reading',
      caption: 'Quiet reading hour in a bright primary classroom.',
      category: 'Literacy',
      image_url: 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222207',
      group_id: '11111111-1111-4111-8111-111111111103',
      title: 'Learning through discovery',
      caption: 'Children using colourful hands-on learning materials.',
      category: 'Activities',
      image_url: 'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222208',
      group_id: '11111111-1111-4111-8111-111111111103',
      title: 'Curious beginnings',
      caption: 'Early years pupils taking part in guided creative play.',
      category: 'Early years',
      image_url: 'https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1200&q=85',
    },
    {
      id: '22222222-2222-4222-8222-222222222209',
      group_id: null,
      title: 'Bright morning focus',
      caption: 'A focused start to the school day at Wesley Nur & Pri.',
      category: 'School life',
      image_url: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1200&q=85',
    },
  ],
}

export async function fetchPublicGallery(): Promise<PublicGalleryData> {
  if (!isSupabaseConfigured || !supabase) return mockGalleryData
  try {
    const [groupsRes, photosRes] = await Promise.all([
      supabase
        .from('gallery_groups')
        .select('id,title,slug,description,event_date,cover_image_url')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('event_date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('gallery_photos')
        .select('id,group_id,title,caption,category,image_url')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false }),
    ])
    if (groupsRes.error || photosRes.error) return mockGalleryData
    const groups = (groupsRes.data ?? []) as PublicGalleryGroup[]
    const photos = (photosRes.data ?? []) as PublicGalleryPhoto[]
    if (groups.length === 0 && photos.length === 0) return mockGalleryData
    return { groups, photos, source: 'supabase' }
  } catch {
    return mockGalleryData
  }
}
