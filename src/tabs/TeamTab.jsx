import InjuryReport from '../components/InjuryReport.jsx'
import Transactions from '../components/Transactions.jsx'
import NextOpponents from '../components/NextOpponents.jsx'

// The Team tab: who is on the roster and who is next — the injury report, the transaction wire
// and next season's opponents. Split out of Schedule (Dec 2026), which had grown to seven phone
// screens; it is also where the offseason's roster material belongs. Each section is fail-soft
// and owns its heading, so a quiet week just shows fewer of them.
export default function TeamTab({ bundle }) {
  return (
    <>
      <InjuryReport />
      <Transactions />
      <NextOpponents bundle={bundle} />
    </>
  )
}
