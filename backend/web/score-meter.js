/* Re-bar a one-voice MusicXML tab in another time signature, or write it at double or
 * half the note values (tempo ×2 / ÷2), without changing what is heard.
 *
 * The automatic meter detection can be wrong (a 4/4 shuffle read as 12/8, a 6/8 read as
 * 4/4): the reader fixes the notation in a click, in the browser, without a new generation.
 * Only one-voice parts (the guitar tabs) are handled; a score with several voices (piano)
 * is returned unchanged. Uses plain DOM methods so it also runs under Node (tests).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SongToSheetMeter = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const METERS = [[4, 4], [3, 4], [6, 8], [12, 8]];
  // Note values in quarter notes, longest first; dotted values included.
  const VALUES = [
    [4, 'whole', 0], [3, 'half', 1], [2, 'half', 0], [1.5, 'quarter', 1], [1, 'quarter', 0],
    [.75, 'eighth', 1], [.5, 'eighth', 0], [.375, '16th', 1], [.25, '16th', 0], [.1875, '32nd', 1],
    [.125, '32nd', 0], [.0625, '64th', 0],
  ];

  const elements = node => Array.from(node.childNodes).filter(child => child.nodeType === 1);
  const first = (node, name) => node.getElementsByTagName(name)[0] || null;
  const text = (node, name) => {
    const found = node && first(node, name);
    return found ? found.textContent.trim() : '';
  };
  const remove = (node, name) => {
    for (const child of elements(node)) if (child.tagName === name) node.removeChild(child);
  };
  const append = (doc, parent, name, value) => {
    const child = doc.createElement(name);
    if (value !== undefined) child.textContent = String(value);
    parent.appendChild(child);
    return child;
  };

  /** Meter, tempo and divisions of a score, or null when it cannot be re-barred. */
  function describe(doc) {
    const parts = doc.getElementsByTagName('part');
    if (parts.length !== 1 || doc.getElementsByTagName('backup').length) return null;
    if (first(doc, 'staves') && Number(text(doc, 'staves')) > 1) return null;
    const time = first(doc, 'time');
    const metronome = first(doc, 'metronome');
    return {
      divisions: Number(text(doc, 'divisions')) || 1,
      meter: time ? [Number(text(time, 'beats')) || 4, Number(text(time, 'beat-type')) || 4] : [4, 4],
      bpm: metronome ? Number(text(metronome, 'per-minute')) || null : null,
    };
  }

  /** Split a length in ticks into note values that can be written (ties join them). */
  function pieces(ticks, divisions) {
    const result = [];
    let left = ticks;
    while (left > 0) {
      const value = VALUES.find(([quarters]) => Number.isInteger(quarters * divisions) && quarters * divisions <= left);
      if (!value) { result.push([left, '64th', 0]); break; }
      const size = value[0] * divisions;
      result.push([size, value[1], value[2]]);
      left -= size;
    }
    return result;
  }

  function setTie(doc, note, start, stop) {
    remove(note, 'tie');
    const notations = first(note, 'notations');
    if (notations) for (const tied of Array.from(notations.getElementsByTagName('tied'))) notations.removeChild(tied);
    if (!start && !stop) return;
    const types = [stop && 'stop', start && 'start'].filter(Boolean);
    // <tie> follows <duration> in a note; <tied> goes in <notations>.
    let anchor = first(note, 'duration');
    const holder = notations || append(doc, note, 'notations');
    const opening = holder.firstChild;
    for (const type of types) {
      const tie = doc.createElement('tie');
      tie.setAttribute('type', type);
      note.insertBefore(tie, anchor.nextSibling);
      anchor = tie;
      const tied = doc.createElement('tied');
      tied.setAttribute('type', type);
      holder.insertBefore(tied, opening);
    }
  }

  function writeLength(doc, note, size, type, dots) {
    first(note, 'duration').textContent = String(size);
    for (const name of ['type', 'dot', 'beam', 'time-modification']) remove(note, name);
    // Order inside <note>: ... duration, tie, voice, type, dot, ...
    const anchor = elements(note).find(child => !['grace', 'chord', 'pitch', 'unpitched', 'rest', 'duration',
      'tie', 'cue', 'instrument', 'footnote', 'level', 'voice'].includes(child.tagName)) || null;
    const typeNode = doc.createElement('type');
    typeNode.textContent = type;
    note.insertBefore(typeNode, anchor);
    for (let i = 0; i < dots; i++) note.insertBefore(doc.createElement('dot'), anchor);
  }

  /**
   * Return the MusicXML re-barred in meter [beats, beatType] with note values multiplied by
   * scale (2: tempo shown ×2, each note twice as long on paper; .5: ÷2). Null if unsupported.
   */
  function rebar(doc, { meter, scale = 1 }) {
    const info = describe(doc);
    if (!info || ![.5, 1, 2].includes(scale)) return null;
    const [beats, beatType] = meter || info.meter;
    const divisions = info.divisions * 2;
    const bar = beats * divisions * 4 / beatType;
    if (!Number.isInteger(bar)) return null;
    const part = doc.getElementsByTagName('part')[0];
    const measures = elements(part).filter(node => node.tagName === 'measure');
    if (!measures.length) return null;

    // Flatten the timeline: [start, length, notes[], before[]] in new ticks.
    const events = [];
    let attributes = null, position = 0, pending = [];
    for (const measure of measures) {
      for (const item of elements(measure)) {
        if (item.tagName === 'attributes') { attributes = attributes || item; continue; }
        if (item.tagName === 'forward') {
          position += Number(text(item, 'duration')) * 2 * scale;
          continue;
        }
        if (item.tagName !== 'note') { pending.push(item); continue; }
        const length = Number(text(item, 'duration')) * 2 * scale;
        if (first(item, 'chord') && events.length) { events[events.length - 1].notes.push(item); continue; }
        events.push({ start: position, length, notes: [item], before: pending });
        pending = [];
        position += length;
      }
    }
    if (!events.length) return null;
    const end = Math.ceil(position / bar) * bar;
    if (position < end) {
      const rest = doc.createElement('note');
      append(doc, rest, 'rest');
      append(doc, rest, 'duration', 1);
      events.push({ start: position, length: end - position, notes: [rest], before: pending, padding: true });
    }

    // New attributes: divisions and time changed, the rest (clef, tuning, capo) kept.
    const header = attributes ? attributes.cloneNode(true) : doc.createElement('attributes');
    remove(header, 'divisions');
    remove(header, 'time');
    const divisionsNode = doc.createElement('divisions');
    divisionsNode.textContent = String(divisions);
    header.insertBefore(divisionsNode, header.firstChild);
    const time = doc.createElement('time');
    append(doc, time, 'beats', beats);
    append(doc, time, 'beat-type', beatType);
    const key = first(header, 'key');
    header.insertBefore(time, key ? key.nextSibling : divisionsNode.nextSibling);
    for (const metronome of Array.from(doc.getElementsByTagName('metronome'))) {
      const value = Number(text(metronome, 'per-minute'));
      if (value) first(metronome, 'per-minute').textContent = String(Math.round(value * scale));
    }
    for (const sound of Array.from(doc.getElementsByTagName('sound'))) {
      const tempo = Number(sound.getAttribute('tempo'));
      if (tempo) sound.setAttribute('tempo', String(Math.round(tempo * scale * 100) / 100));
    }

    for (const measure of measures) part.removeChild(measure);
    const bars = [];
    const barAt = index => {
      while (bars.length <= index) {
        const measure = doc.createElement('measure');
        measure.setAttribute('number', String(bars.length + 1));
        if (!bars.length) measure.appendChild(header);
        part.appendChild(measure);
        bars.push(measure);
      }
      return bars[index];
    };
    const ties = note => new Set(Array.from(note.getElementsByTagName('tie')).map(tie => tie.getAttribute('type')));
    for (const event of events) {
      let start = event.start, left = event.length, firstPiece = true;
      const tied = event.notes.map(ties);
      while (left > 0) {
        const index = Math.floor(start / bar);
        const room = Math.min(left, (index + 1) * bar - start);
        const measure = barAt(index);
        if (firstPiece) for (const item of event.before) measure.appendChild(item);
        const parts = pieces(room, divisions);
        parts.forEach(([size, type, dots], number) => {
          const last = left - size <= 0 && number === parts.length - 1;
          event.notes.forEach((source, order) => {
            const note = firstPiece && number === 0 ? source : source.cloneNode(true);
            const sounding = !first(note, 'rest');
            const opening = firstPiece && number === 0;
            writeLength(doc, note, size, type, dots);
            if (sounding) setTie(doc, note, !last || tied[order].has('start'), !opening || tied[order].has('stop'));
            if (order && !first(note, 'chord')) note.insertBefore(doc.createElement('chord'), note.firstChild);
            if (!sounding) for (const name of ['notations', 'tie']) remove(note, name);
            measure.appendChild(note);
          });
        });
        start += room;
        left -= room;
        firstPiece = false;
      }
    }
    return doc;
  }

  function transform(source, options, { DOMParser: Parser = globalThis.DOMParser, XMLSerializer: Serializer = globalThis.XMLSerializer } = {}) {
    const doc = new Parser().parseFromString(source, 'application/xml');
    const result = rebar(doc, options);
    return result ? new Serializer().serializeToString(result) : null;
  }

  function inspect(source, { DOMParser: Parser = globalThis.DOMParser } = {}) {
    return describe(new Parser().parseFromString(source, 'application/xml'));
  }

  return { METERS, transform, inspect, pieces };
});
