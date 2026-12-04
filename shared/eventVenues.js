// shared/eventVenues.js — where Chicago's ticketed venues stand, for live events whose feed has no coordinates
// (CHI ATLAS's /api/events adds venue lat/lon; older answers don't). Matched by name, loosely: lower case, no
// punctuation, no leading "the". Keys are the names Ticketmaster uses; `also` lists other spellings.
const V = (name, lat, lon, also = []) => ({ name, lat, lon, also })

export const EVENT_VENUES = [
  // arenas and stadiums
  V('United Center', 41.8807, -87.6742), V('Soldier Field', 41.8623, -87.6167), V('Wrigley Field', 41.9484, -87.6553),
  V('Rate Field', 41.8299, -87.6338, ['Guaranteed Rate Field', 'Comiskey Park']), V('Wintrust Arena', 41.8537, -87.6213),
  V('Credit Union 1 Arena', 41.8742, -87.656, ['UIC Pavilion']), V('Huntington Bank Pavilion at Northerly Island', 41.864, -87.6095, ['Huntington Bank Pavilion', 'Northerly Island']),
  V('McCormick Place', 41.8517, -87.6155, ['Arie Crown Theater', 'McCormick Place Lakeside']),
  // the Loop's theatres and halls
  V('The Chicago Theatre', 41.8855, -87.6272, ['Chicago Theatre']), V('Auditorium Theatre', 41.8758, -87.6253, ['Auditorium Theatre of Roosevelt University']),
  V('Cadillac Palace Theatre', 41.8846, -87.6339), V('CIBC Theatre', 41.8806, -87.6291), V('James M. Nederlander Theatre', 41.884, -87.6287, ['Nederlander Theatre']),
  V('Lyric Opera House', 41.8826, -87.6375, ['Civic Opera House', 'Lyric Opera of Chicago']), V('Symphony Center', 41.8792, -87.6251, ['Orchestra Hall']),
  V('Goodman Theatre', 41.8846, -87.6301), V('Harris Theater for Music and Dance', 41.884, -87.6219, ['Harris Theater']),
  V('Jay Pritzker Pavilion', 41.8827, -87.6218, ['Pritzker Pavilion', 'Millennium Park']), V('Studebaker Theater', 41.8766, -87.6247, ['Fine Arts Building']),
  V('Chicago Cultural Center', 41.8837, -87.6249), V('Art Institute of Chicago', 41.8796, -87.6237), V("Jazz Showcase", 41.873, -87.6271, ["Joe Segal's Jazz Showcase"]),
  V('Reggies', 41.8562, -87.6267, ["Reggie's"]), V('Buddy Guy\'s Legends', 41.8742, -87.6263, ['Legends']),
  // River North, Streeterville, the lakefront
  V('House of Blues Chicago', 41.8884, -87.629, ['House of Blues']), V("Andy's Jazz Club", 41.8905, -87.6266),
  V('Chicago Shakespeare Theater', 41.8918, -87.6094, ['Navy Pier', 'The Yard at Chicago Shakespeare']), V('Broadway Playhouse', 41.8977, -87.6223, ['Broadway Playhouse at Water Tower Place']),
  V('Museum of Contemporary Art Chicago', 41.8972, -87.6214, ['MCA Chicago', 'Museum of Contemporary Art']), V('Lookingglass Theatre', 41.897, -87.6242),
  V('Field Museum', 41.8663, -87.617, ['The Field Museum']), V('Shedd Aquarium', 41.8676, -87.614), V('Adler Planetarium', 41.8663, -87.6068),
  V('Lincoln Park Zoo', 41.9211, -87.634), V('Museum of Science and Industry', 41.7906, -87.583),
  // West Loop, Pilsen, the near west
  V('Fifth Third Arena', 41.8786, -87.6766, ['USG Arena at Blackhawks Ice Center', 'Blackhawks Ice Center']), V('ChiTown Movies', 41.8495, -87.6566),
  V('City Winery Chicago', 41.8846, -87.6573, ['City Winery']), V('Bottom Lounge', 41.8854, -87.6614), V('Thalia Hall', 41.8578, -87.6574),
  V('Radius Chicago', 41.8526, -87.6436, ['Radius']), V('Salt Shed', 41.9068, -87.6602, ['The Salt Shed']), V('The Hideout', 41.9134, -87.6625, ['Hideout']),
  // Old Town, Lincoln Park, Lakeview, Wicker Park
  V('The Second City', 41.9113, -87.6354, ['Second City']), V('Steppenwolf Theatre', 41.9116, -87.6487, ['Steppenwolf']), V('Royal George Theatre', 41.9135, -87.6488),
  V('Zanies Comedy Club', 41.9103, -87.6346, ['Zanies']), V('Kingston Mines', 41.9289, -87.6491, ['Kingston Mines Chicago Blues Center']), V('Cubby Bear', 41.9476, -87.6567),
  V('Park West', 41.9184, -87.6365), V('Lincoln Hall', 41.9259, -87.6496), V('Apollo Theater Chicago', 41.9254, -87.649, ['Apollo Theater']),
  V("Joe's on Weed St", 41.911, -87.6495, ["Joe's Live"]), V('The Vic Theatre', 41.9396, -87.6538, ['Vic Theatre']), V('Metro', 41.9497, -87.6588, ['Metro Chicago']),
  V('Schubas', 41.9396, -87.6634, ['Schubas Tavern']), V('Athenaeum Center', 41.9411, -87.6699, ['Athenaeum Theatre']), V('Beat Kitchen', 41.9395, -87.6814),
  V('Concord Music Hall', 41.9182, -87.6929), V('Subterranean', 41.9103, -87.6772), V('Chop Shop', 41.9104, -87.6785), V('Empty Bottle', 41.9004, -87.6866),
  // north of the map (listed so the card can say where they are)
  V('Riviera Theatre', 41.9686, -87.6595), V('Byline Bank Aragon Ballroom', 41.9696, -87.6585, ['Aragon Ballroom']), V('Green Mill', 41.969, -87.6597, ['Green Mill Cocktail Lounge']), V('Gentile Arena', 41.9998, -87.6577),
]

export const normVenue = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the /, '')

const INDEX = []
for (const v of EVENT_VENUES) for (const n of [v.name, ...v.also]) INDEX.push([normVenue(n), v])
INDEX.sort((a, b) => b[0].length - a[0].length) // the longest name wins ("Huntington Bank Pavilion at Northerly Island" over "Northerly Island")

// The venue's place, or null: an exact name first, then a whole-word containment either way ("Metro Chicago" ⊃ "metro").
export function findVenue(name) {
  const n = normVenue(name)
  if (!n) return null
  for (const [k, v] of INDEX) if (k === n) return v
  const words = ` ${n} `
  for (const [k, v] of INDEX) if (k.length >= 5 && (words.includes(` ${k} `) || (n.length >= 6 && ` ${k} `.includes(words)))) return v
  return null
}
