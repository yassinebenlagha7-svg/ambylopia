/**
 * Privacy notice (KVKK "aydınlatma metni" / GDPR Art. 13). Shown before sign-up and
 * in Privacy & about. Changing the substance requires bumping PRIVACY_VERSION on the
 * server (Settings.privacy_version), which makes new sign-ups accept the new text.
 */
export function PrivacyNotice({ version }: { version: string }) {
  return (
    <div className="notice">
      <p className="muted small">
        Version {version} · Aydınlatma metni / Privacy notice
      </p>
      <h3>Who is responsible</h3>
      <p>
        AmblyPlay is a student research prototype developed for a TÜBİTAK 2209
        university project. The project team acts as data controller. Contact us
        through the project repository at
        github.com/yassinebenlagha7-svg/ambylopia.
      </p>
      <h3>What we process, and why</h3>
      <ul>
        <li>
          <strong>Your account:</strong> a username you choose and a password,
          stored only as an Argon2id hash. Purpose: to provide the account (KVKK
          Art. 5/2-c; GDPR Art. 6(1)(b)).
        </li>
        <li>
          <strong>Child profiles:</strong> a nickname picked from a fixed list
          of animal names, game results, training settings and your consent
          records. Real names, birth dates and health information are never
          requested and must not be entered. Purpose: running the games and
          showing progress, on the basis of your explicit consent per profile
          (KVKK Art. 5/1; GDPR Art. 6(1)(a)), which you can withdraw at any
          time.
        </li>
        <li>
          <strong>Optional camera summaries:</strong> only if you enable camera
          features. Video is analysed in your browser and never uploaded; only
          per-round percentages are stored.
        </li>
        <li>
          <strong>Security records:</strong> a session cookie (strictly
          necessary, no tracking or advertising cookies), action names in an
          audit log, and IP addresses in short-lived rate-limit counters and
          rotating server logs. Purpose: protecting the service (legitimate
          interest).
        </li>
      </ul>
      <h3>Where data is processed</h3>
      <p>
        The service is hosted on Microsoft Azure in the European Union and
        reached through Cloudflare. Both act as processors and may process data
        outside Türkiye; by creating an account you agree to this transfer (KVKK
        Art. 9).
      </p>
      <h3>How long we keep it</h3>
      <p>
        Sessions expire after 8 hours. Account and profile data are kept until
        you erase them. Server logs rotate within days. Encrypted backups are
        kept for up to 7 days, so erased data disappears from backups within a
        week.
      </p>
      <h3>Your rights</h3>
      <p>
        You can see all data on your dashboards, download everything as JSON
        (Privacy &amp; about → Export), erase any child profile and then delete
        your account yourself. You may also exercise your rights under KVKK Art.
        11 and GDPR Art. 15–22, and complain to the Turkish Personal Data
        Protection Authority (KVKK) or an EU supervisory authority.
      </p>
      <p className="muted small">
        AmblyPlay is not a medical device, gives no diagnosis or treatment, and
        has not been clinically evaluated.
      </p>
    </div>
  );
}
