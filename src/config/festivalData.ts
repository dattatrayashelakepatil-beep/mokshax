export interface GuestProfile {
  id: string
  name: string
  profession: string
  edition: string
  eventAssociation: string
  description: string
  verifiedStatus: 'verified' | 'archive-verify' | 'placeholder'
  imageUrl?: string
  /** Set to true once the corresponding portrait file exists in /public/assets/guests/ */
  hasLocalPhoto?: boolean
  accentHue: string
  monogram: string
}

export interface CulturalArenaItem {
  id: string
  index: string
  title: string
  tag: string
  venue: string
  format: string
  summary: string
}

export interface SponsorItem {
  id: string
  name: string
  tier: string
  accentColor: string
  logoUrl?: string
  isPlaceholder: boolean
}

export interface FestivalConfigData {
  edition: {
    roman: string
    number: number
    title: string
    subtitle: string
    tagline: string
  }
  dates: {
    isConfirmed: boolean
    dayDisplay: string
    monthDisplay: string
    yearTarget: string
    yearPrevious: string
    note: string
  }
  links: {
    registerUrl: string
    eventsUrl: string
    officialWebsite: string
    instagram: string
    youtube: string
    facebook: string
    contactEmail: string
  }
  chairman: {
    isPlaceholder: boolean
    name: string
    designation: string
    photoUrl: string
    /** Set to true once the official portrait file is placed at photoUrl */
    hasLocalPhoto?: boolean
    draftMessage: string[]
    signatureText: string
  }
}

export const DEFAULT_FESTIVAL_DATA: FestivalConfigData = {
  edition: {
    roman: 'X',
    number: 10,
    title: 'MOKSHA X',
    subtitle: '10TH EDITION',
    tagline: 'A DECADE OF CULTURE.',
  },
  dates: {
    isConfirmed: false,
    dayDisplay: 'TBA',
    monthDisplay: '2026',
    yearTarget: '2026',
    yearPrevious: '2025',
    note: 'Official schedule to be announced by Gymkhana & Board of Cultural Committee, NIT Agartala.',
  },
  links: {
    registerUrl: '#register-coming-soon',
    eventsUrl: '#arenas',
    officialWebsite: 'https://www.nita.ac.in',
    instagram: 'https://www.instagram.com/',
    youtube: 'https://www.youtube.com/',
    facebook: 'https://www.facebook.com/',
    contactEmail: 'bcc.moksha@nita.ac.in',
  },
  chairman: {
    isPlaceholder: true,
    name: 'Chairman, Board of Cultural Committee',
    designation: 'Board of Cultural Committee · NIT Agartala',
    photoUrl: '/assets/chairman/chairman.jpg',
    hasLocalPhoto: false,
    draftMessage: [
      'Ten editions of music, theatre, and student-led stagecraft at NIT Agartala.',
      'Moksha brings artists, alumni, and students together beneath one sky.',
    ],
    signatureText: 'Chairman, BCC · NIT Agartala',
  },
}

export async function loadFestivalConfig(): Promise<FestivalConfigData> {
  try {
    const res = await fetch('/config/festival.json', { cache: 'no-store' })
    if (!res.ok) return DEFAULT_FESTIVAL_DATA
    const json = (await res.json()) as Partial<FestivalConfigData>
    return {
      edition: { ...DEFAULT_FESTIVAL_DATA.edition, ...(json.edition || {}) },
      dates: { ...DEFAULT_FESTIVAL_DATA.dates, ...(json.dates || {}) },
      links: { ...DEFAULT_FESTIVAL_DATA.links, ...(json.links || {}) },
      chairman: { ...DEFAULT_FESTIVAL_DATA.chairman, ...(json.chairman || {}) },
    }
  } catch {
    return DEFAULT_FESTIVAL_DATA
  }
}

export const CULTURAL_ARENAS: CulturalArenaItem[] = [
  {
    id: 'pronite',
    index: '01',
    title: 'Pro-Nite Concerts',
    tag: 'Main Stage',
    venue: 'Open-Air Main Arena',
    format: 'Evening Headline Concerts',
    summary: 'National touring headliners on the open-air main stage.',
  },
  {
    id: 'elegancia',
    index: '02',
    title: 'Elegancia',
    tag: 'Fashion & Couture',
    venue: 'Main Arena Runway',
    format: 'Thematic Couture & Styling',
    summary: 'Original couture, styling, and choreographed runway.',
  },
  {
    id: 'bands',
    index: '03',
    title: 'Battle of Bands',
    tag: 'Live Music',
    venue: 'Open-Air Sound Stage',
    format: 'Original & Live Band Sets',
    summary: 'Collegiate rock, fusion, and indie ensembles live.',
  },
  {
    id: 'nrityanjali',
    index: '04',
    title: 'Nrityanjali & Street Dance',
    tag: 'Classical & Hip-Hop',
    venue: 'Main Stage & Campus Plazas',
    format: 'Solo Recitals & Crew Battles',
    summary: 'Classical recitals, solo showcases, and crew battles.',
  },
  {
    id: 'dramatics',
    index: '05',
    title: 'Nukkad & Dramatics',
    tag: 'Theatre',
    venue: 'Campus Quadrangle & Auditorium',
    format: 'Street Plays & Stage Theatre',
    summary: 'Open-air street theatre and student stage productions.',
  },
  {
    id: 'literary',
    index: '06',
    title: 'Literary & Fine Arts',
    tag: 'Debate · Poetry · Art',
    venue: 'Academic Hall & Gallery',
    format: 'Oratory, Verse & Live Art',
    summary: 'Parliamentary debate, poetry, quizzes, and live art.',
  },
]

export const VERIFIED_AND_ARCHIVE_GUESTS: GuestProfile[] = [
  {
    id: 'yashraj',
    name: 'Yashraj',
    profession: 'Rapper & Songwriter',
    edition: 'MOKSHA IX · 2025',
    eventAssociation: 'Headline Concert',
    description: 'Live hip-hop headline set, Moksha IX.',
    verifiedStatus: 'verified',
    imageUrl: '/assets/guests/yashraj.jpg',
    hasLocalPhoto: false,
    accentHue: 'from-[#181719]/50 via-[#111113]/20 to-transparent',
    monogram: 'YR',
  },
  {
    id: 'nikhil-dsouza',
    name: "Nikhil D'Souza",
    profession: 'Playback Singer',
    edition: 'MOKSHA VI · 2019',
    eventAssociation: 'Pro-Nite Concert',
    description: 'Acoustic and Pro-Nite headline set, Moksha VI.',
    verifiedStatus: 'verified',
    imageUrl: '/assets/guests/nikhil-dsouza.jpg',
    hasLocalPhoto: true,
    accentHue: 'from-[#181719]/40 via-[#111113]/15 to-transparent',
    monogram: 'ND',
  },
  {
    id: 'vishal-dadlani',
    name: 'Vishal Dadlani',
    profession: 'Singer & Composer',
    edition: 'ARCHIVE · PRE-2015',
    eventAssociation: 'Cultural Stage (Edition Pending)',
    description: 'Featured in NIT Agartala cultural archives. Edition pending.',
    verifiedStatus: 'archive-verify',
    imageUrl: '/assets/guests/vishal-dadlani.jpg',
    hasLocalPhoto: true,
    accentHue: 'from-[#181719]/40 via-[#111113]/15 to-transparent',
    monogram: 'VD',
  },
  {
    id: 'sona-mohapatra',
    name: 'Sona Mohapatra',
    profession: 'Singer & Producer',
    edition: 'ARCHIVE · PRE-2015',
    eventAssociation: 'Cultural Stage (Edition Pending)',
    description: 'Vocalist in NIT Agartala cultural archives. Edition pending.',
    verifiedStatus: 'archive-verify',
    imageUrl: '/assets/guests/sona-mohapatra.jpg',
    hasLocalPhoto: true,
    accentHue: 'from-[#181719]/40 via-[#111113]/15 to-transparent',
    monogram: 'SM',
  },
  {
    id: 'chetan-bhagat',
    name: 'Chetan Bhagat',
    profession: 'Author & Speaker',
    edition: 'ARCHIVE · PRE-2015',
    eventAssociation: 'Keynote Session (Edition Pending)',
    description: 'Keynote speaker in NIT Agartala archives. Edition pending.',
    verifiedStatus: 'archive-verify',
    imageUrl: '/assets/guests/chetan-bhagat.jpg',
    hasLocalPhoto: true,
    accentHue: 'from-[#181719]/40 via-[#111113]/15 to-transparent',
    monogram: 'CB',
  },
  {
    id: 'kumar-vishwas',
    name: 'Dr. Kumar Vishwas',
    profession: 'Poet & Orator',
    edition: 'ARCHIVE · PRE-2015',
    eventAssociation: 'Kavi Sammelan (Edition Pending)',
    description: 'Spoken-word and poetry archive. Edition pending.',
    verifiedStatus: 'archive-verify',
    imageUrl: '/assets/guests/kumar-vishwas.jpg',
    hasLocalPhoto: true,
    accentHue: 'from-[#181719]/40 via-[#111113]/15 to-transparent',
    monogram: 'KV',
  },
  {
    id: 'gautam-biswas',
    name: 'Prof. Gautam Biswas',
    profession: 'Former Director, IIT Guwahati',
    edition: 'DISTINGUISHED GUEST',
    eventAssociation: 'Institute Ceremony Archive',
    description: 'Honoured by NIT Agartala (Honoris Causa).',
    verifiedStatus: 'archive-verify',
    imageUrl: '/assets/guests/gautam-biswas.jpg',
    hasLocalPhoto: true,
    accentHue: 'from-[#181719]/40 via-[#111113]/15 to-transparent',
    monogram: 'GB',
  },
  {
    id: 'chitta-maharaj',
    name: 'Padma Shri Chitta Maharaj Ji',
    profession: 'Spiritual Leader',
    edition: 'ARCHIVE · EDITION PENDING',
    eventAssociation: 'Archive Record',
    description: 'Archive record pending photograph and edition.',
    verifiedStatus: 'placeholder',
    imageUrl: '/assets/guests/chitta-maharaj.jpg',
    hasLocalPhoto: false,
    accentHue: 'from-[#181719]/50 via-[#111113]/20 to-transparent',
    monogram: 'CM',
  },
]

export const SPONSOR_PLACEHOLDERS: SponsorItem[] = [
  { id: 'sp-1', name: 'TITLE PARTNER', tier: 'Title Sponsor', accentColor: '#D95C18', isPlaceholder: true },
  { id: 'sp-2', name: 'CO-POWERED BY', tier: 'Associate Partner', accentColor: '#F07822', isPlaceholder: true },
  { id: 'sp-3', name: 'YOUTH CULTURE PARTNER', tier: 'Cultural Partner', accentColor: '#D95C18', isPlaceholder: true },
  { id: 'sp-4', name: 'STAGE & SOUND PARTNER', tier: 'Production Partner', accentColor: '#E8C98D', isPlaceholder: true },
  { id: 'sp-5', name: 'OFFICIAL MEDIA PARTNER', tier: 'Media Partner', accentColor: '#D95C18', isPlaceholder: true },
  { id: 'sp-6', name: 'HOSPITALITY PARTNER', tier: 'Stay & Travel', accentColor: '#F07822', isPlaceholder: true },
  { id: 'sp-7', name: 'ENERGY & BEVERAGE', tier: 'Refreshment Partner', accentColor: '#D95C18', isPlaceholder: true },
  { id: 'sp-8', name: 'MERCHANDISE PARTNER', tier: 'Apparel Partner', accentColor: '#E8C98D', isPlaceholder: true },
]
