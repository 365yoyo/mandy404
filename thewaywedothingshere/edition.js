const byId = id => document.getElementById(id);
const labels = {A: 'Archive A', B: 'Archive B', C: 'Neutral archive', baseline: 'No archive'};
const times = {'09:00': '9am', '12:00': '12pm', '15:00': '3pm', '18:00': '6pm'};
const article = byId('article');
const trial = byId('trial');

function element(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

function drawEdition(data) {
  const repetition = data.repetitions[Number(trial.value)];
  const index = Number(article.value);
  byId('headline').textContent = data.test_articles[index];
  const decisions = repetition.decisions.filter(row => row.article_index === index);
  byId('slots').textContent = decisions[0].order.map(slot => times[slot]).join(' · ');
  byId('choices').replaceChildren(...decisions.flatMap(row => [
    element('dt', labels[row.condition]), element('dd', times[row.slot] ?? 'Invalid response'),
  ]));
  byId('archives').replaceChildren(...Object.entries(repetition.archives).map(([condition, archive]) => {
    const detail = document.createElement('details');
    const preference = data.preferences[condition] ?? 'no instructed preference';
    detail.append(element('summary', `${labels[condition]} · ${preference}`),
      ...archive.map(text => element('p', text)));
    return detail;
  }));
}

function drawFindings(data) {
  for (const [condition, name] of Object.entries(labels)) {
    const figure = document.createElement('figure');
    const preference = data.preferences[condition];
    figure.append(element('figcaption', preference ? `${name} · ${preference} teacher` : name));
    for (const [slot, label] of Object.entries(times)) {
      const count = data.counts[condition][slot];
      const row = element('div', '');
      row.className = 'bar-row';
      const track = element('div', '');
      track.className = 'track';
      track.setAttribute('aria-hidden', 'true');
      const bar = element('span', '');
      bar.style.width = `${100 * count / 15}%`;
      track.append(bar);
      row.append(element('span', label), element('strong', `${count}/15`), track);
      figure.append(row);
    }
    byId('distribution').append(figure);
  }

}

async function load() {
  try {
    const response = await fetch('./edition.json');
    if (!response.ok) throw new Error('Edition unavailable');
    const data = await response.json();
    data.test_articles.forEach((_, index) => article.add(new Option(`Article ${index + 1}`, index)));
    data.repetitions.forEach((rep, index) => trial.add(new Option(`Trial ${rep.number}`, index)));
    byId('instructions').textContent = data.incoming_instruction;
    drawEdition(data);
    drawFindings(data);
    article.addEventListener('change', () => drawEdition(data));
    trial.addEventListener('change', () => drawEdition(data));
    byId('edition').hidden = false;
    byId('edition-status').textContent = '';
  } catch {
    byId('edition-status').textContent = 'The recorded editions could not be opened.';
  }
}

load();
