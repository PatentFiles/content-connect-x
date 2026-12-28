/** Complete review edition; only the server publication establishes an effective version. */
import catalog from '../legal/catalog.mjs';
export const TRUST_PAGES=Object.freeze(catalog.documents);
export const TRUST_LINKS=Object.freeze([...Object.entries(catalog.documents).map(([slug,doc])=>[slug,doc.title]),['privacy-requests','Privacy requests'],['legal-center','Legal acknowledgments']]);
