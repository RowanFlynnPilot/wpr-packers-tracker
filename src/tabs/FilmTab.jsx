import FilmRoom from '../components/FilmRoom.jsx'
import ChunkLeaders from '../components/ChunkLeaders.jsx'
import DriveDNA from '../components/DriveDNA.jsx'
import Deferred from '../components/Deferred.jsx'

// The Film room tab. (Its chart, GameFlow, is a further lazy chunk — that's where recharts lives.)
export default function FilmTab() {
  // The two season boards read EVERY game's summary (fifteen reads, ~10 MB by December), so
  // they wait until the reader scrolls toward them; the tab opens on the one game it shows.
  return <><FilmRoom /><Deferred><ChunkLeaders /><DriveDNA /></Deferred></>
}
