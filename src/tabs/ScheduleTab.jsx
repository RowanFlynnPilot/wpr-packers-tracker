import { WPR_NEWS } from '../config.js'
import Section from '../components/Section.jsx'
import WhereToWatch from '../components/WhereToWatch.jsx'
import Schedule from '../components/Schedule.jsx'
import NextAtLambeau from '../components/NextAtLambeau.jsx'
import ColdLedger from '../components/ColdLedger.jsx'
import Deferred from '../components/Deferred.jsx'
import Coverage from '../components/Coverage.jsx'
import SponsorBand from '../components/SponsorBand.jsx'
import ThisDay from '../components/ThisDay.jsx'
import GameArchive from '../components/GameArchive.jsx'

// The Schedule tab. The game-day guide leads it — prime placement is the product being sold.
// (Injuries, roster moves and next season's opponents moved to the Team tab, Dec 2026.)
export default function ScheduleTab() {
  return (
    <>
      <WhereToWatch />
      <Section kicker="The season" title="The schedule"><Schedule /></Section>
      <NextAtLambeau />
      <Deferred><ColdLedger /></Deferred>
      {WPR_NEWS && <Coverage />}
      <SponsorBand />
      <ThisDay />
      <Deferred><GameArchive /></Deferred>
    </>
  )
}
