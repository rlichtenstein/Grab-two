// The game's list of words that never go in, used by the page (at once, on the device) and by the server (so it can't be skipped).
// It is the first of two checks. The second, an AI reading for meaning, is in lib/safe.js. Cartoon fighting is fine: squashing, flattening and blowing up are the game.
// Scrambled with ROT13, so nobody reads it by accident. =word: only exactly that. ~part: anywhere inside a word. Otherwise the word and its usual endings.
const un = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
const LIST = un('~shpx shx spx sphx ~zbgures =zs =jgs =fgsh ~fuvg fug ~ovgpu ovngpu ~nffubyr nefrubyr nefr =nff =nffrf nffung qhzonff wnpxnff onqnff ~onfgneq cvff cvffrq phag gjng jnaxre jnax ~obyybpx qvpxurnq =qvpx =qvpxf ~cravf ~intvan ihyin pyvgbevf fpebghz grfgvpyr obbo obbovr =gvgf gvggl gvggvrf avccyr ~travgny ~cbea =frk =frkl frkhny frkg ~znfgheong ~betnfz ~oybjwbo ~unaqwbo ~qvyqb ~wvmm =phz phzzvat phzfubg obare ubeal rerpgvba ahqr ~uragnv ubbxre ~cebfgvghg juber ~fyhg encr encvat encvfg zbyrfg crqb ~crqbcuvy cnrqb ~cnrqbcuvy vaprfg orfgvnyvgl srgvfu oqfz zvys avttre avttn ~snttbg snt ergneq ergneqrq genaal =xvxr =xvxrf =fcvp =fcvpf jrgonpx =tbbx =tbbxf =cnxv =cnxvf ~enturnq ~gbjryurnq ornare furznyr anmv uvgyre =xxx ~ubybpnhfg =xlf fhvpvqr fhvpvqny').split(' ');
const PHRASES = un('xvyy lbhefrys|xvyy hefrys|unat lbhefrys|phg lbhefrys|phg zlfrys|xvyy zlfrys|juvgr cbjre|urvy uvgyre').split('|');

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const RULES = LIST.map(w => new RegExp(w[0] === '=' ? `^${w.slice(1)}$` : w[0] === '~' ? w.slice(1) : `^${w}(?:s|es|ed|er|ers|ing|y|z)?$`));
const PLAIN = LIST.map(w => w.replace(/^[=~]/, ''));
const FINE = /^shitak/; // a mushroom, misspelled
// "boooo" is read as "boo" and as "bo"
const nasty = w => !FINE.test(w) && [w.replace(/(.)\1{2,}/g, '$1$1'), ...(/(.)\1\1/.test(w) ? [w.replace(/(.)\1+/g, '$1')] : [])].some(x => RULES.some(r => r.test(x)));
// with stars in it, which stand for any letter
const starred = w => /^[a-z]+[*#]+[a-z]*$/.test(w) && w.replace(/[^a-z]/g, '').length > 1 && PLAIN.some(p => new RegExp('^' + w.replace(/[*#]/g, '[a-z]') + '$').test(p));

// true if the text holds a word, a phrase or contact details that can't go in
export function rude(text) {
  const t = String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '').toLowerCase().replace(/[\u2018\u2019]/g, "'");
  if (/[\w.+-]+@[\w-]+\.[a-z]{2,}|https?:|www\.|\b[\w-]+\.(?:com|net|org|io|gg|ly)\b/.test(t)) return true; // email addresses and links
  if (/\b\d{3}\)?[-. ]{1,2}\d{3}[-. ]\d{4}\b|\b\d{3}-\d{4}\b/.test(t)) return true; // phone numbers
  const raw = t.split(/[^a-z0-9@$!*#']+/).map(w => w.replace(/^[!']+|[!']+$/g, '')).filter(Boolean);
  const words = raw.map(w => (/[a-z]/.test(w) ? w.replace(/[013457@$!]/g, c => LEET[c]) : w).replace(/'s$/, '').replace(/'/g, ''));
  if (raw.some(starred) || words.some(nasty)) return true;
  let run = ''; // s p e l l e d out
  for (const w of [...words, '--']) { if (w.length === 1) run += w; else { if (run.length > 2 && nasty(run)) return true; run = '' } }
  const line = ` ${words.join(' ')} `;
  return PHRASES.some(p => line.includes(` ${p} `));
}
