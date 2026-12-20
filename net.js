// Flatmates v3: the shared world. Residents live in db docs (residents/<id>), everyone online shares presence
// through the room. Without these (signed out, local preview) the game runs on this device alone.
const wait = (p, ms) => Promise.race([p.catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);

export async function connect() {
  const use = typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function' ? window.claude.use : null;
  if (!use) return null;
  const [db, room, user] = await Promise.all(['db', 'room', 'user'].map(n => wait(use(n), 25000)));
  let id = null;
  if (user) id = await wait(user.id(), 10000);
  return { db, room, user, id };
}

// Names come from the platform; we cache them and never store them.
export function nameBook(user) {
  const names = new Map();
  let pending = false;
  return {
    get: id => (id && names.get(id)) || '',
    async want(ids) {
      if (!user || pending) return;
      const need = ids.filter(i => i && !names.has(i));
      if (!need.length) return;
      pending = true;
      try {
        const ps = await user.profiles(need);
        for (const i of need) names.set(i, (ps && ps[i] && ps[i].name) || 'Neighbour');
      } catch (e) { for (const i of need) names.set(i, 'Neighbour'); }
      pending = false;
    },
  };
}
