// Flanker, built in the MERIT builder. Each step holds its words and the clicks that perform them.
export const id = 'flanker';
export const file = 'Flanker.txt';
export const summary = 'draft';
export const design = [];
export const trials = {};
export const steps = [
  {
    title: 'Name the task',
    text: 'Open the builder. In Task Name, type Flanker.',
    shot: 'name',
    do: async (h) => { await h.type('Task Name', 'Flanker'); },
  },
];
