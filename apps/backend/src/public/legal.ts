import type { Lang } from '@byggvir/shared'
import type { SiteSettings } from '@byggvir/shared/schemas'

import type { Html } from './html.ts'

import { html } from './html.ts'

export type LegalPage = 'privacy' | 'terms'

export const LEGAL_UPDATED = '2026-12-30'

interface LegalFacts {
  site: SiteSettings
  base: string
  source_url: string
  google: boolean
}

const hostOf = (address: string): string => new URL(address).host

const hasComments = ({ comments_url, comments_site }: SiteSettings): boolean =>
  comments_url !== '' && comments_site !== ''

const shuffled = (address: string): string =>
  Buffer.from([...address].toReversed().join('')).toString('base64')

const mail = (address: string, show: string, needsScript: string): Html =>
  html`<button type="button" class="reveal" data-contact="${shuffled(address)}">${show}</button
    ><noscript> (${needsScript})</noscript>`

const isGithub = (address: string): boolean => hostOf(address) === 'github.com'

const questions = (source_url: string, elsewhere: string): Html =>
  isGithub(source_url)
    ? html`<a href="${source_url.replace(/\/+$/, '')}/issues">GitHub</a>`
    : html`<a href="${source_url}">${elsewhere}</a>`

const contactSv = ({ site: { contact_name, contact_email }, source_url }: LegalFacts): Html =>
  html`<h2>Kontakt</h2>
    <p>
      ${
        contact_name === ''
          ? 'Sajten drivs av administratören som bjuder in redaktörerna.'
          : html`Sajten drivs av ${contact_name}.`
      }
      ${contact_email === '' ? 'Vänd dig till den som bjöd in dig.' : html`Skriv till ${mail(contact_email, 'visa e-postadressen', 'kräver JavaScript')}.`}
    </p>
    <p>Tekniska frågor och fel i programmet tas upp på ${questions(source_url, 'sidan för källkoden')}.</p>`

const contactEn = ({ site: { contact_name, contact_email }, source_url }: LegalFacts): Html =>
  html`<h2>Contact</h2>
    <p>
      ${
        contact_name === ''
          ? 'The site is run by the administrator who invites the editors.'
          : html`The site is run by ${contact_name}.`
      }
      ${contact_email === '' ? 'Contact the person who invited you.' : html`Write to ${mail(contact_email, 'show the email address', 'needs JavaScript')}.`}
    </p>
    <p>
      Technical questions and faults in the software belong on
      ${questions(source_url, 'the source code page')}.
    </p>`

const privacySv = (facts: LegalFacts): Html => {
  const { site, base, google } = facts

  return html`<p>
      ${site.site_name} på ${hostOf(base)} är en receptsamling som alla kan läsa. Bara inbjudna personer har
      konto. Här står vilka uppgifter sajten hanterar och varför. Uppgifterna säljs inte och används inte för
      reklam, och sajten har ingen besöksstatistik eller spårning.
    </p>
    <h2>När du bara läser</h2>
    <ul>
      <li>
        Servern för en teknisk logg över anrop, med IP-adress, tid och sidans adress. Den används för att
        hålla sajten igång och säker.
      </li>
      <li>
        Om du väljer språk eller mått sparas valet i en kaka i din webbläsare i upp till ett år. Startar du en
        timer sparas den i webbläsaren, liksom sidor du har öppnat, så att de går att läsa utan internet.
      </li>
      <li>
        Ett recept kan innehålla bilder som ligger på en annan webbplats. Då hämtar din webbläsare dem
        därifrån, och den webbplatsen ser din IP-adress.
      </li>
    </ul>
    <h2>När du har ett konto</h2>
    <ul>
      <li>Namnet du anger, din roll och när kontot skapades.</li>
      <li>
        Dina passkeys: den publika nyckeln, ett namn och ett datum. Fingeravtryck och ansikte lämnar aldrig
        din enhet.
      </li>
      <li>Vilka recept och bilder du har lagt till, och betygen du har satt.</li>
      <li>API-nycklar och anslutna appar: namn, när de skapades och när de senast användes.</li>
      <li>En kaka som håller dig inloggad i upp till 90 dagar sedan du senast använde sajten.</li>
    </ul>
    <p>
      Uppgifterna behövs för att du ska kunna logga in och för att samlingen ska fungera. Administratörer ser
      namn och e-postadress för alla konton. Besökare ser inte vem som har lagt in ett recept, och bara
      snittbetyget och antalet betyg.
    </p>
    ${
      google
        ? html`<h2>När du loggar in med Google</h2>
            <p>
              Väljer du Google får sajten ditt namn, din e-postadress, adressen till din profilbild och ett id
              för ditt Google-konto. Id:t och e-postadressen sparas för att känna igen dig nästa gång. Namnet
              sparas bara om du inte har angett något eget, och profilbilden sparas inte. Sajten får aldrig
              ditt lösenord och kan inte läsa din e-post, dina kontakter eller dina filer.
            </p>
            <p>
              Uppgifterna från Google används bara till inloggningen och ditt konto. De lämnas inte vidare
              till någon annan och används inte till reklam. Du kan koppla från Google under Inställningar om
              du har en passkey, och ta bort sajten på
              <a href="https://myaccount.google.com/connections">sidan för anslutningar i ditt Google-konto</a
              >. E-postadressen på själva kontot finns kvar tills kontot tas bort.
            </p>`
        : ''
    }
    ${
      hasComments(site)
        ? html`<h2>Kommentarer</h2>
            <p>
              Kommentarer och betyg från besökare sköts av en egen server, ${hostOf(site.comments_url)}. Din
              webbläsare hämtar kommentarsfältet därifrån när du öppnar ett publikt recept, så den servern ser
              din IP-adress. Loggar du in där och skriver något sparas det du skriver, ditt namn och
              uppgifterna från inloggningen på den servern.
            </p>`
        : ''
    }
    <h2>När du använder Android-appen</h2>
    <p>
      Appen pratar bara med den här sajten. På telefonen sparas recept och bilder du har öppnat, dina timrar,
      dina val av språk och mått och, om du loggar in, en nyckel till ditt konto. När du loggar in får sajten
      veta vad telefonen heter, så att du känner igen den under Inställningar, och när appen senast användes.
      När du loggar ut slutar nyckeln att gälla och sparade recept tas bort. Bilder du tar eller väljer
      skickas bara när du själv lägger till dem.
    </p>
    <h2>När du ansluter din Grotti</h2>
    <p>
      Grotti är en app för inköpslistor och skafferi som körs på en egen server. Ansluter du ditt konto där
      sparar sajten serverns adress, ditt namn i Grotti, vad du har godkänt och de nycklar som ger tillgång.
      Nycklarna visas aldrig för någon. Grotti får veta sajtens namn och adress och när anslutningen används.
      När du lägger ingredienser på en inköpslista skickas receptets namn, dess adress och ingredienserna till
      din Grotti, och de sparas där. Vilken lista du valde senast sparas i webbläsaren. När du kopplar från
      under Inställningar raderas allt detta här, och sajten ber Grotti att sluta godta nycklarna.
    </p>
    <h2>Vem som får uppgifterna</h2>
    <p>
      Uppgifterna finns på sajtens egen server och i dess säkerhetskopior. De lämnas bara vidare om lagen
      kräver det. Ansluter du själv en app eller en AI-assistent till ditt konto kan den läsa recepten på dina
      vägnar, och ändra dem om du har godkänt det, tills du tar bort den under Inställningar.
    </p>
    <h2>Hur länge de sparas</h2>
    <p>
      Kontots uppgifter sparas så länge kontot finns. När en administratör tar bort kontot försvinner namn,
      e-postadress, passkeys, Google-koppling, Grotti-anslutning, nycklar och betyg. Recepten och bilderna
      finns kvar i samlingen, utan koppling till dig. I säkerhetskopior finns uppgifterna kvar tills kopiorna
      byts ut.
    </p>
    <h2>Dina rättigheter</h2>
    <p>
      Du kan be om en kopia av dina uppgifter, få dem rättade eller få kontot borttaget, och invända mot hur
      de används. Uppgifterna om ditt konto hanteras för att ge dig den tjänst du har bett om, och loggen med
      stöd av intresset att hålla sajten säker. Är du missnöjd kan du klaga hos dataskyddsmyndigheten, i
      Sverige
      <a href="https://www.imy.se/">Integritetsskyddsmyndigheten</a>.
    </p>
    ${contactSv(facts)}`
}

const privacyEn = (facts: LegalFacts): Html => {
  const { site, base, google } = facts

  return html`<p>
      ${site.site_name} at ${hostOf(base)} is a recipe collection that anyone can read. Only invited people
      have an account. This page says which data the site handles and why. The data is not sold or used for
      advertising, and the site has no visitor statistics or tracking.
    </p>
    <h2>When you only read</h2>
    <ul>
      <li>
        The server keeps a technical log of requests, with IP address, time and page address. It is used to
        keep the site running and secure.
      </li>
      <li>
        If you choose a language or measures, the choice is kept in a cookie in your browser for up to a year.
        A timer you start is kept in the browser, and so are pages you have opened, so that they can be read
        without internet.
      </li>
      <li>
        A recipe can contain pictures that are stored on another website. Your browser then fetches them from
        there, and that website sees your IP address.
      </li>
    </ul>
    <h2>When you have an account</h2>
    <ul>
      <li>The name you give, your role and when the account was created.</li>
      <li>
        Your passkeys: the public key, a name and a date. Fingerprints and faces never leave your device.
      </li>
      <li>Which recipes and pictures you have added, and the ratings you have given.</li>
      <li>API tokens and connected apps: name, when they were created and when they were last used.</li>
      <li>A cookie that keeps you signed in for up to 90 days after you last used the site.</li>
    </ul>
    <p>
      The data is needed for you to sign in and for the collection to work. Administrators see the name and
      email address of every account. Visitors do not see who added a recipe, and see only the average rating
      and the number of ratings.
    </p>
    ${
      google
        ? html`<h2>When you sign in with Google</h2>
            <p>
              If you choose Google, the site receives your name, your email address, the address of your
              profile picture and an id for your Google account. The id and the email address are stored to
              recognise you next time. The name is stored only if you have not given one yourself, and the
              profile picture is not stored. The site never receives your password and cannot read your email,
              contacts or files.
            </p>
            <p>
              The data from Google is used only for signing in and for your account. It is not passed on to
              anyone else and is not used for advertising. You can unlink Google under Settings if you have a
              passkey, and remove the site on
              <a href="https://myaccount.google.com/connections"
                >the connections page of your Google Account</a
              >. The email address on the account itself stays until the account is deleted.
            </p>`
        : ''
    }
    ${
      hasComments(site)
        ? html`<h2>Comments</h2>
            <p>
              Comments and ratings from visitors are handled by a separate server,
              ${hostOf(site.comments_url)}. Your browser fetches the comment section from there when you open
              a public recipe, so that server sees your IP address. If you sign in there and write something,
              what you write, your name and the data from the sign-in are stored on that server.
            </p>`
        : ''
    }
    <h2>When you use the Android app</h2>
    <p>
      The app talks only to this site. On the phone it keeps recipes and pictures you have opened, your
      timers, your choices of language and measures and, if you sign in, a key to your account. When you sign
      in, the site learns what the phone is called, so that you recognise it under Settings, and when the app
      was last used. When you sign out the key stops working and saved recipes are removed. Pictures you take
      or choose are sent only when you add them yourself.
    </p>
    <h2>When you connect your Grotti</h2>
    <p>
      Grotti is an app for shopping lists and the pantry that runs on a server of its own. If you connect your
      account there, the site stores the address of the server, your name in Grotti, what you approved and the
      keys that give access. The keys are never shown to anyone. Grotti learns the name and address of this
      site and when the connection is used. When you put ingredients on a shopping list, the name of the
      recipe, its address and the ingredients are sent to your Grotti and stored there. The list you chose
      last is kept in the browser. When you disconnect under Settings all of this is deleted here, and the
      site asks Grotti to stop accepting the keys.
    </p>
    <h2>Who receives the data</h2>
    <p>
      The data is on the site's own server and in its backups. It is passed on only if the law requires it. If
      you connect an app or an AI assistant to your account, it can read the recipes on your behalf, and
      change them if you approved that, until you remove it under Settings.
    </p>
    <h2>How long it is kept</h2>
    <p>
      Account data is kept for as long as the account exists. When an administrator deletes the account, the
      name, email address, passkeys, Google link, Grotti connection, tokens and ratings are removed. The
      recipes and pictures stay in the collection, with no connection to you. Backups hold the data until they
      are replaced.
    </p>
    <h2>Your rights</h2>
    <p>
      You can ask for a copy of your data, have it corrected or have the account deleted, and object to how it
      is used. The data about your account is handled to give you the service you asked for, and the log on
      the basis of the interest in keeping the site secure. If you are not satisfied you can complain to the
      data protection authority, in Sweden <a href="https://www.imy.se/en/">Integritetsskyddsmyndigheten</a>.
    </p>
    ${contactEn(facts)}`
}

const termsSv = (facts: LegalFacts): Html => {
  const { site, base } = facts

  return html`<p>
      De här villkoren gäller för ${site.site_name} på ${hostOf(base)}. Genom att använda sajten godkänner du
      dem.
    </p>
    <h2>Läsa och laga</h2>
    <p>
      Alla får läsa, skriva ut och laga recepten som är publika. Recept som kommer från någon annan har källan
      angiven, och rättigheterna till dem finns hos den som skrev dem.
    </p>
    <h2>Konto</h2>
    <p>
      Konton ges bara till inbjudna. Håll din inloggning för dig själv och ge inte vidare en inbjudan utan att
      fråga. En administratör kan stänga ett konto, till exempel om det missbrukas. Du kan när som helst be
      att få ditt konto borttaget.
    </p>
    <h2>Det du lägger till</h2>
    <p>
      Du behåller rättigheterna till dina egna texter och bilder. Genom att lägga till dem låter du sajten
      spara och visa dem, och andra redaktörer ändra dem, också efter att ditt konto har tagits bort. Lägg
      bara till sådant du får dela, och ange källan när receptet är någon annans. Lägg inte till något
      olagligt eller kränkande.
    </p>
    <h2>Om något ska tas bort</h2>
    <p>
      Finns något här som är ditt och som du inte vill ha på sajten, eller som är fel, hör av dig enligt nedan
      så tittar vi på det.
    </p>
    <h2>Allergier och matsäkerhet</h2>
    <p>
      Recepten, måtten, tiderna och uppgifterna om allergener kan vara fel. Läs alltid på förpackningen och
      använd ditt eget omdöme, särskilt vid allergi eller celiaki.
    </p>
    <h2>Ansvar</h2>
    <p>
      Sajten är gratis och tillhandahålls i befintligt skick. Den kan ändras, ligga nere eller läggas ner. Den
      som driver sajten ansvarar inte för skador som kommer av att den används, så långt lagen tillåter det.
    </p>
    <h2>Programmet och uppgifterna</h2>
    <p>
      Programmet bakom sajten är öppen källkod under
      <a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU AGPL-3.0</a>. Licensen gäller programmet, inte
      recepten. Hur personuppgifter hanteras står i <a href="/privacy">integritetspolicyn</a>.
    </p>
    <h2>Ändringar</h2>
    <p>Villkoren kan ändras. Datumet överst visar när det senast skedde.</p>
    ${contactSv(facts)}`
}

const termsEn = (facts: LegalFacts): Html => {
  const { site, base } = facts

  return html`<p>
      These terms apply to ${site.site_name} at ${hostOf(base)}. By using the site you agree to them.
    </p>
    <h2>Reading and cooking</h2>
    <p>
      Anyone may read, print and cook the recipes that are public. Recipes that come from someone else name
      their source, and the rights to them stay with whoever wrote them.
    </p>
    <h2>Accounts</h2>
    <p>
      Accounts are given only to invited people. Keep your sign-in to yourself and do not pass on an
      invitation without asking. An administrator can close an account, for example if it is misused. You can
      ask to have your account deleted at any time.
    </p>
    <h2>What you add</h2>
    <p>
      You keep the rights to your own texts and pictures. By adding them you let the site store and show them,
      and other editors change them, also after your account has been deleted. Add only what you are allowed
      to share, and name the source when the recipe is someone else's. Do not add anything illegal or abusive.
    </p>
    <h2>If something should be removed</h2>
    <p>
      If something here is yours and you do not want it on the site, or if it is wrong, get in touch as
      described below and we will look at it.
    </p>
    <h2>Allergies and food safety</h2>
    <p>
      The recipes, measures, times and allergen information can be wrong. Always read the label and use your
      own judgement, especially with an allergy or celiac disease.
    </p>
    <h2>Liability</h2>
    <p>
      The site is free and provided as it is. It can change, be unavailable or close. Whoever runs the site is
      not liable for damage that comes from using it, as far as the law allows.
    </p>
    <h2>The software and your data</h2>
    <p>
      The software behind the site is open source under the
      <a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU AGPL-3.0</a>. That licence covers the software,
      not the recipes. How personal data is handled is described in the <a href="/privacy">privacy policy</a>.
    </p>
    <h2>Changes</h2>
    <p>The terms can change. The date at the top shows when they last did.</p>
    ${contactEn(facts)}`
}

const bodies: Record<LegalPage, Record<Lang, (facts: LegalFacts) => Html>> = {
  privacy: { sv: privacySv, en: privacyEn },
  terms: { sv: termsSv, en: termsEn },
}

export const legalBody = (page: LegalPage, lang: Lang, facts: LegalFacts): Html => bodies[page][lang](facts)
