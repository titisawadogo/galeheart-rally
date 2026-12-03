import { GameLink } from '/core/net.js';
const $ = id => document.getElementById(id);
let launching = false;
function launchRace() {
  if (launching) return;
  launching = true;
  document.body.classList.add('leaving');
  location.assign($('launch-race').href);
}
const link = new GameLink({
  onCommand(command, slot) {
    if (slot === 0 && command.type === 'button' && command.pressed !== false && ['2','A'].includes(command.button)) launchRace();
  },
  onPresence(presence) {
    const count=presence.slots?.filter(s=>s.occupied).length||0;const connected=count>0;
    $('connection-dot').classList.toggle('connected', !!connected);
    $('connection-status').textContent = connected ? `Phone connected / ${count} of 4 players` : 'Connect your phone to begin';
    sendProfile();
  },
});
function sendProfile() { link.feedback({type:'controller-profile',profile:'launcher'}); }
const profileTimer = setInterval(sendProfile, 850);
window.addEventListener('pagehide', () => clearInterval(profileTimer));
$('launch-race').addEventListener('click', event => { event.preventDefault(); launchRace(); });
window.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target === document.body && !event.repeat) { event.preventDefault(); launchRace(); }
});
async function pair() {
  $('pair-error').hidden = $('pair-retry').hidden = true;
  $('pair-loading').hidden = false;
  try {
    const response = await fetch('/api/pairing');
    if (!response.ok) throw new Error('Pairing unavailable');
    const {url,qr} = await response.json();
    $('pair-qr').src = qr;
    $('pair-qr').hidden = false;
    $('pair-url').href = url;
    $('pair-url').textContent = url.replace(/^https?:\/\//,'');
    $('pair-url').hidden = false;
    $('pair-loading').hidden = true;
  } catch {
    $('pair-loading').hidden = true;
    $('pair-error').textContent = 'Could not prepare the phone connection. Check that the game server is running, then try again.';
    $('pair-error').hidden = $('pair-retry').hidden = false;
  }
}
$('pair-retry').addEventListener('click', pair);
pair();
fetch('/api/games').then(response=>response.json()).then(games=>{const race=games.find(game=>game.slug==='galeheart-rally');if(race)$('launch-race').href=race.url;}).catch(()=>{});
