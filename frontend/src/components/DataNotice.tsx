import { RETENTION_DAYS } from "../local/store";

export const NOTICE_VERSION = "2026-12-v1";
export const ISSUES_URL =
  "https://github.com/yassinebenlagha7-svg/ambylopia/issues";

/**
 * Privacy notice written to the KVKK (Law No. 6698, Art. 10) and GDPR (Art. 13)
 * information duties. It describes the static GitHub Pages build, where all
 * data stays in the visitor's browser. It is not legal advice and has not been
 * reviewed by a lawyer.
 */
export function DataNotice() {
  return (
    <div className="prose">
      <p className="small muted">
        Version {NOTICE_VERSION}. Applies to the website version of AmblyPlay
        (GitHub Pages). Not reviewed by a lawyer.
      </p>
      <h2>Who is responsible</h2>
      <p>
        AmblyPlay is a student research prototype prepared for a TÜBİTAK 2209
        proposal. It is not a company and not a certified medical device. On
        this website,{" "}
        <strong>everything you enter stays in this browser</strong>. The project
        team never receives it, so the team does not act as a data controller
        for it. If you take part in a study, the study's own consent form names
        the controller for the data you choose to send. Contact:{" "}
        <a href={ISSUES_URL} rel="noreferrer" target="_blank">
          the project's GitHub issues
        </a>{" "}
        (do not post personal data there).
      </p>
      <h2>What is stored, and why</h2>
      <ul>
        <li>
          <strong>Adult account:</strong> username, password hash (PBKDF2), role
          and plan. Used to sign in and to keep families apart on a shared
          device.
        </li>
        <li>
          <strong>Child profile:</strong> a nickname, an age band, and which eye
          is weaker. Which eye is weaker is health-related information. It is
          stored only after a parent's explicit consent, and only to send the
          right colour to each eye.
        </li>
        <li>
          <strong>Play data:</strong> game, time, duration, hits and settings.
          Used for progress charts, adherence and difficulty suggestions.
        </li>
        <li>
          <strong>Questionnaires and page-load times</strong>, without your
          account name, to evaluate the prototype.
        </li>
      </ul>
      <p>
        Legal basis: the parent's explicit consent (KVKK Art. 6(2) and 5(1);
        GDPR Art. 6(1)(a), 8 and 9(2)(a)). We do not ask for real names, dates
        of birth, photos, addresses or e-mail addresses.
      </p>
      <h2>Optional features</h2>
      <ul>
        <li>
          <strong>Camera monitor</strong> (off by default): video is analysed
          inside the browser and never stored or sent. Only percentages are
          kept.
        </li>
        <li>
          <strong>AI coach via OpenAI</strong> (off by default): only if a
          parent opts in and someone enters their own OpenAI API key. Then
          anonymous totals (age band, minutes, accuracy percentages, no nickname
          or IDs) are sent to OpenAI in the USA. This is a cross-border transfer
          (KVKK Art. 9; GDPR Chapter V), made on your explicit consent and
          subject to OpenAI's API terms. Without it, a built-in rule-based coach
          is used.
        </li>
      </ul>
      <h2>How long</h2>
      <p>
        Rounds older than {RETENTION_DAYS} days are deleted automatically. The
        rest stays until you erase it, delete the account, or clear this
        browser's site data.
      </p>
      <h2>Your rights</h2>
      <p>
        You can see and download everything (Export), correct a profile, erase a
        profile or the whole account, and withdraw consent at any time (KVKK
        Art. 11; GDPR Art. 15–21). Withdrawal stops play and new data
        immediately. You may complain to the Turkish Personal Data Protection
        Authority (KVKK) or to your EU supervisory authority.
      </p>
      <h2>Security</h2>
      <p>
        The site is served over HTTPS, loads no third-party scripts, trackers or
        fonts, and uses a strict Content Security Policy. Anyone with full
        access to this device can read browser storage, so use your own device
        profile.
      </p>
    </div>
  );
}
