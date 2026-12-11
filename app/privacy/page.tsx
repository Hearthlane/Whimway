export default function Page() {
  return (
    <article className="wrap legal-page">
      <h1>Privacy policy</h1>
      <p>Last updated December 11, 2026. Whimway is operated by {"{{OPERATOR_NAME}}"} in Ontario, Canada. This policy explains what the Whimway app and website collect, why, and the choices you have. Questions or requests: {"{{CONTACT_EMAIL}}"}.</p>
      <h2>The short version</h2>
      <ul>
        <li>You can use Whimway without an account. Your taste profile, people and plans stay on your device unless you sign in.</li>
        <li>We never sell your data, and there is no advertising tracking.</li>
        <li>Location is used only when you tap Near me, rounded to about 100 metres, and not stored on our servers.</li>
        <li>You can delete everything from Settings at any time.</li>
      </ul>
      <h2>What we collect</h2>
      <ul>
        <li><b>What you ask for.</b> The words of your request and your choices (who, when, budget, area, mood). These are sent to our server to build the plan and are not kept after the plan is made, except in short-lived error logs.</li>
        <li><b>Approximate location.</b> Only when you tap Near me. It is rounded to about 100 metres and used as the planning area for that request.</li>
        <li><b>A random install ID.</b> Created on your device to apply fair-use limits and to count anonymous votes. It is not linked to your name or email unless you sign in.</li>
        <li><b>Usage statistics, only if you allow them.</b> Event names such as plan saved, with the install ID and a timestamp. Never your prompts, places or location.</li>
        <li><b>Anonymous votes.</b> When you answer a poll, react to a stop or rate an outing, we store the install ID, the place or category, and up or down. Results only count once five or more different people have reacted, and nobody can read individual votes.</li>
        <li><b>Your email address, only if you sign in.</b> Used to send a one-time sign-in code and to sync your profile, people and saved plans across devices.</li>
        <li><b>Sponsored placements.</b> When a clearly labelled sponsored place is shown or tapped, we count the view or tap with the install ID. No profile is built for advertising.</li>
      </ul>
      <h2>What we do not collect</h2>
      <p>Contacts, photos, health or financial details, browsing history outside Whimway, or advertising identifiers. Whimway does not track you across other apps or websites.</p>
      <h2>Who helps us run Whimway</h2>
      <ul>
        <li><b>Google Maps Platform</b> receives the planning area and search terms to find places, opening hours, photos and routes.</li>
        <li><b>Anthropic (Claude)</b> receives your request and a list of candidate places to choose stops and write descriptions. Anthropic does not use this data to train its models under its commercial terms.</li>
        <li><b>Supabase</b> hosts our database and sign-in, in Canada (Montréal).</li>
        <li><b>Cloudflare</b> serves the website and passes requests to our server.</li>
      </ul>
      <p>These providers process data only to provide their service to us. Some may process data outside Canada.</p>
      <h2>Sharing plans</h2>
      <p>When you share a plan, the link contains the stops, times and title. Private notes, dietary and access needs and personal starting points are removed. Signed-in users can revoke their share links, and deleting a saved plan removes its links.</p>
      <h2>How long we keep data</h2>
      <ul>
        <li>Data on your device stays until you delete it or remove the app.</li>
        <li>Account data stays until you delete your account.</li>
        <li>Fair-use counters are kept for up to 24 hours. Usage statistics and anonymous votes are kept for up to 24 months.</li>
        <li>Server logs are kept for up to 30 days.</li>
      </ul>
      <h2>Your choices and rights</h2>
      <ul>
        <li>Turn usage statistics on or off in Settings.</li>
        <li>Delete data on this device, your history, or your whole account in Settings. Deleting your account removes your profile, people, saved plans and share links from our servers.</li>
        <li>You can ask for a copy of your data or a correction by writing to {"{{CONTACT_EMAIL}}"}. We reply within 30 days. You can also contact the Office of the Privacy Commissioner of Canada.</li>
      </ul>
      <h2>Children</h2>
      <p>Whimway is not directed to children under 13, and we do not knowingly collect their personal information. If you think a child has given us information, write to us and we will delete it.</p>
      <h2>Changes</h2>
      <p>If we change this policy, we will update the date above and, for important changes, tell you in the app.</p>
    </article>
  );
}
