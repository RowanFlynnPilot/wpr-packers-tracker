import { WPR_NEWS } from '../config.js'
import Section from '../components/Section.jsx'
import WhereToWatch from '../components/WhereToWatch.jsx'
import Schedule from '../components/Schedule.jsx'
import NextAtLambeau from '../components/NextAtLambeau.jsx'
import ColdLedger from '../components/ColdLedger.jsx'
import InjuryReport from '../components/InjuryReport.jsx'
import Transactions from '../components/Transactions.jsx'
import NextOpponents from '../components/NextOpponents.jsx'
import Coverage from '../components/Coverage.jsx'
import SponsorBand from '../components/SponsorBand.jsx'
import ThisDay from '../components/ThisDay.jsx'

// The Schedule tab. The game-day guide leads it — prime placement is the product being sold.
// `quiet` (season over, or the offseason): the roster moves and next year's opponents are on
// the Season tab then, so they aren't repeated here.
export default function ScheduleTab({ bundle, quiet }) {
  return (
    <>
      <WhereToWatch />
      <Section kicker="The season" title="The schedule"><Schedule /></Section>
      <NextAtLambeau />
      <ColdLedger />
      <InjuryReport />
      {!quiet && <Transactions />}
      {!quiet && <NextOpponents bundle={bundle} />}
      {WPR_NEWS && <Coverage />}
      <SponsorBand />
      <ThisDay />
    </>
  )
}
