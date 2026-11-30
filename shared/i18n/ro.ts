/**
 * The single Romanian text resource (NFR1). Every user-facing string of the API and
 * the web app comes from here, so another language can be added as a sibling file.
 * Placeholders use `{name}` and are filled by `t()`.
 */
export const ro = {
  'app.name': 'Smart Pantry',
  'app.shortName': 'Cămara',

  // Navigation
  'nav.inventory': 'Inventar',
  'nav.useSoon': 'De folosit',
  'nav.receipt': 'Bon',
  'nav.meals': 'Rețete',
  'nav.shopping': 'Cumpărături',
  'nav.more': 'Mai mult',
  'nav.plans': 'Planuri',
  'nav.privacy': 'Confidențialitate',
  'nav.account': 'Cont',
  'nav.logout': 'Deconectare',

  // Common
  'common.save': 'Salvează',
  'common.cancel': 'Anulează',
  'common.delete': 'Șterge',
  'common.edit': 'Editează',
  'common.retry': 'Încearcă din nou',
  'common.loading': 'Se încarcă…',
  'common.confirm': 'Confirmă',
  'common.optional': '(opțional)',
  'common.all': 'Toate',
  'common.none': '—',

  // Login (FR1.1)
  'login.title': 'Autentificare',
  'login.email': 'Email',
  'login.password': 'Parolă',
  'login.submit': 'Intră în cont',
  'login.invalidCredentials': 'Emailul sau parola nu sunt corecte.',
  'login.privacyLink': 'Cum folosim datele tale',

  // Inventory (FR2)
  'inventory.title': 'Inventar',
  'inventory.add': 'Adaugă produs',
  'inventory.scan': 'Scanează un bon',
  'inventory.emptyTitle': 'Cămara ta e goală deocamdată',
  'inventory.emptyText': 'Începe prin a adăuga un produs sau scanează un bon de cumpărături.',
  'inventory.filterCategory': 'Categorie',
  'inventory.filterLocation': 'Loc de depozitare',
  'inventory.deleteConfirm': 'Sigur vrei să ștergi „{name}”?',
  'inventory.consume': 'Consumat',
  'inventory.usePart': 'Folosit parțial',
  'inventory.discard': 'Aruncat',
  'inventory.useQuantity': 'Cantitate folosită',
  'inventory.noResults': 'Niciun produs pentru filtrele alese.',

  // Item form (FR2.1)
  'item.formTitleAdd': 'Produs nou',
  'item.formTitleEdit': 'Editează produsul',
  'item.name': 'Nume',
  'item.category': 'Categorie',
  'item.quantity': 'Cantitate',
  'item.unit': 'Unitate',
  'item.expiryDate': 'Data expirării',
  'item.location': 'Loc de depozitare',

  // Categories (FR2.5)
  'category.dairy': 'Lactate',
  'category.meat_fish': 'Carne și pește',
  'category.fruit_vegetables': 'Fructe și legume',
  'category.bakery': 'Panificație',
  'category.dry_goods': 'Produse uscate și cereale',
  'category.canned': 'Conserve și borcane',
  'category.frozen': 'Congelate',
  'category.drinks': 'Băuturi',
  'category.sauces_spices': 'Sosuri și condimente',
  'category.other': 'Altele',

  // Locations (FR2.5)
  'location.fridge': 'Frigider',
  'location.freezer': 'Congelator',
  'location.pantry': 'Cămară',
  'location.other': 'Altundeva',

  // Units (FR2.1)
  'unit.pcs': 'buc',
  'unit.g': 'g',
  'unit.kg': 'kg',
  'unit.ml': 'ml',
  'unit.l': 'l',
  'unit.pack': 'pachet',

  // Urgency (FR4.1)
  'urgency.expired': 'Expirat',
  'urgency.urgent': 'Urgent',
  'urgency.soon': 'În curând',
  'urgency.ok': 'OK',
  'urgency.none': 'Fără dată',

  // Use soon (FR4.2)
  'useSoon.title': 'De folosit curând',
  'useSoon.empty': 'Nimic nu expiră în următoarele 7 zile.',

  // Receipts (FR3)
  'receipt.title': 'Scanează un bon',
  'receipt.takePhoto': 'Fă o poză',
  'receipt.upload': 'Încarcă o imagine',
  'receipt.formats': 'Formate acceptate: JPEG, PNG sau WebP, maximum 10 MB.',
  'receipt.badFormat': 'Fișierul nu este acceptat. Folosește JPEG, PNG sau WebP, maximum 10 MB.',
  'receipt.imageUnreadable': 'Nu am putut citi imaginea. Încearcă o altă poză.',
  'receipt.status.uploaded': 'Încărcat',
  'receipt.status.processing': 'Se procesează…',
  'receipt.status.ready': 'Gata de verificat',
  'receipt.status.failed': 'Nu a reușit',
  'receipt.status.confirmed': 'Confirmat',
  'receipt.status.discarded': 'Renunțat',
  'receipt.canLeave': 'Poți părăsi ecranul; revino oricând să verifici bonul.',
  'receipt.failure.extraction_failed': 'Nu am putut citi bonul.',
  'receipt.failure.no_food_lines': 'Nu am găsit produse alimentare pe bon.',
  'receipt.failure.stuck': 'Procesarea a durat prea mult.',
  'receipt.manualEntry': 'Adaugă manual',
  'receipt.reviewTitle': 'Verifică produsele',
  'receipt.reviewHint': 'Doar rândurile păstrate vor fi adăugate în inventar.',
  'receipt.price': 'Preț',
  'receipt.confidence': 'Încredere',
  'receipt.removeLine': 'Elimină rândul',
  'receipt.confirm': 'Adaugă în inventar',
  'receipt.discard': 'Renunță la bon',
  'receipt.confirmed': 'Produsele au fost adăugate în inventar.',
  'receipt.noLines': 'Nu a rămas niciun rând de adăugat.',
  'receipt.newScan': 'Scanează alt bon',

  // Meals (FR5)
  'meals.title': 'Idei de mese',
  'meals.servings': 'Porții',
  'meals.time': 'Timp disponibil',
  'meals.minutes': '{minutes} minute',
  'meals.generate': 'Arată idei',
  'meals.generating': 'Pregătim ideile…',
  'meals.failed': 'Nu am putut pregăti idei de mese acum.',
  'meals.have': 'Ai acasă',
  'meals.missing': 'Lipsește',
  'meals.steps': 'Pași',
  'meals.cooking': 'Gătesc asta',
  'meals.cookingRecorded': 'Am notat. Poftă bună! Actualizează inventarul după ce gătești.',
  'meals.addMissing': 'Adaugă ce lipsește pe listă',
  'meals.chooseList': 'Lista',
  'meals.newList': 'Listă nouă',
  'meals.addedMissing': 'Ingredientele lipsă au fost adăugate pe listă.',
  'meals.nothingMissing': 'Ai tot ce trebuie.',

  // Shopping (FR6)
  'shopping.title': 'Liste de cumpărături',
  'shopping.newList': 'Listă nouă',
  'shopping.listName': 'Numele listei',
  'shopping.create': 'Creează',
  'shopping.empty': 'Nu ai încă nicio listă.',
  'shopping.itemName': 'Produs',
  'shopping.addItem': 'Adaugă',
  'shopping.youHave': 'Ai acasă: {amount}',
  'shopping.keep': 'Păstrează',
  'shopping.reduce': 'Redu cantitatea',
  'shopping.remove': 'Elimină',
  'shopping.back': 'Înapoi la liste',
  'shopping.noItems': 'Lista este goală.',

  // Plans (FR7)
  'plans.title': 'Planuri',
  'plans.free.name': 'Gratuit',
  'plans.free.description': 'Inventar limitat și funcțiile de bază.',
  'plans.premium.name': 'Premium',
  'plans.premium.description':
    'Inventar nelimitat, scanare de bonuri și idei de mese fără limită.',
  'plans.family.name': 'Familie',
  'plans.family.description': 'Tot ce are Premium, plus partajare în familie și funcții extinse.',
  'plans.perMonth': '{price} EUR/lună',
  'plans.perYear': 'sau {price} EUR/an',
  'plans.free.price': '0 EUR',
  'plans.subscribe': 'M-aș abona',
  'plans.intentMessage':
    'Mulțumim! Acesta este un test: nu s-a perceput nicio plată. Ne ajută să știm că te interesează.',

  // Privacy (FR8.1)
  'privacy.title': 'Confidențialitate',
  'privacy.storedTitle': 'Ce date păstrăm',
  'privacy.stored':
    'Emailul contului, produsele din inventar, rândurile extrase din bonuri, listele de cumpărături, ideile de mese și evenimentele de utilizare.',
  'privacy.whyTitle': 'De ce le păstrăm',
  'privacy.why':
    'Ca să îți arătăm ce ai acasă, ce expiră curând, ce poți găti și ce să cumperi, și ca să măsurăm dacă aplicația este utilă în acest pilot.',
  'privacy.aiTitle': 'Ce trimitem furnizorului de inteligență artificială',
  'privacy.ai':
    'Pentru bonuri trimitem doar imaginea bonului. Pentru idei de mese trimitem doar numele produselor, cantitățile, unitățile, cât de curând expiră, numărul de porții și timpul disponibil. Nu trimitem emailul, numele sau identificatorul tău.',
  'privacy.photosTitle': 'Pozele bonurilor',
  'privacy.photos':
    'Poza unui bon este ștearsă după ce confirmi sau renunți la bon, sau la cel mult 7 zile după încărcare.',
  'privacy.deleteTitle': 'Cum îți ștergi contul',
  'privacy.delete':
    'Din ecranul Cont poți șterge contul și toate datele lui. Ștergerea este definitivă.',
  'privacy.backToLogin': 'Înapoi la autentificare',

  // Account (FR8.2)
  'account.title': 'Cont',
  'account.deleteTitle': 'Șterge contul',
  'account.deleteWarning':
    'Se vor șterge definitiv contul, gospodăria, inventarul, bonurile, listele, ideile de mese și evenimentele de utilizare.',
  'account.deleteTypePrompt': 'Scrie {word} pentru a confirma.',
  'account.deleteWord': 'STERGE',
  'account.deleteButton': 'Șterge definitiv contul',

  // API errors (NFR5, NFR10)
  'errors.generic': 'A apărut o eroare. Te rugăm să încerci din nou.',
  'errors.validation': 'Unele câmpuri nu sunt completate corect.',
  'errors.unauthorized': 'Sesiunea a expirat. Te rugăm să te autentifici din nou.',
  'errors.notFound': 'Înregistrarea nu a fost găsită.',
  'errors.conflict': 'Acțiunea nu este posibilă în starea curentă.',
  'errors.network': 'Nu ne-am putut conecta la server. Verifică internetul și încearcă din nou.',
  'errors.payloadTooLarge': 'Fișierul este prea mare.',

  // Field validation (NFR5)
  'validation.required': 'Câmpul este obligatoriu.',
  'validation.invalid': 'Valoarea nu este validă.',
  'validation.nameLength': 'Numele trebuie să aibă între 1 și 100 de caractere.',
  'validation.quantityPositive': 'Cantitatea trebuie să fie mai mare decât 0.',
  'validation.unit': 'Alege o unitate din listă.',
  'validation.category': 'Alege o categorie din listă.',
  'validation.location': 'Alege un loc de depozitare din listă.',
  'validation.date': 'Data trebuie să aibă formatul AAAA-LL-ZZ.',
  'validation.receiptType': 'Folosește o imagine JPEG, PNG sau WebP.',
  'validation.receiptSize': 'Imaginea trebuie să aibă cel mult 10 MB.',
  'validation.servings': 'Alege între 1 și 8 porții.',
  'validation.time': 'Alege 15, 30 sau 60 de minute.',
  'validation.plan': 'Plan necunoscut.',
  'validation.deleteConfirm': 'Scrie exact cuvântul de confirmare.',
  'validation.useTooMuch': 'Cantitatea folosită nu poate depăși cantitatea rămasă.',
  'validation.email': 'Introdu o adresă de email validă.',
  'validation.lines': 'Păstrează cel puțin un rând.',
} as const;

export type MessageKey = keyof typeof ro;

/** Fills `{name}` placeholders. Unknown placeholders are left visible so they are noticed. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const template: string = ro[key];
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** Type guard for keys built at runtime, e.g. `category.${value}`. */
export function isMessageKey(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(ro, key);
}
