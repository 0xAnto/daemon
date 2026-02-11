import type { UISchema } from '../../types'

// ---------------------------------------------------------------------------
// Notes / Journal App Schema
// ---------------------------------------------------------------------------

export const notesSchema: UISchema = {
  version: '1.0',
  mode: 'notes',
  persistent_chat: true,
  theme_hints: {
    accent_color: '#f59e0b',
  },
  layout: {
    type: 'stack',
    children: [
      {
        id: 'journal_prompt',
        component: 'journal_prompt',
        props: {
          prompt: "What are three things you're grateful for today?",
          category: 'gratitude',
        },
      },
      {
        type: 'row',
        children: [
          {
            id: 'mood',
            component: 'mood_tracker',
            props: {
              title: 'Your Mood',
              entries: [
                { date: '2026-02-04', mood: 4, label: 'good' },
                { date: '2026-02-05', mood: 5, label: 'great' },
                { date: '2026-02-06', mood: 3, label: 'okay' },
                { date: '2026-02-07', mood: 4, label: 'good' },
                { date: '2026-02-08', mood: 4, label: 'good' },
                { date: '2026-02-09', mood: 5, label: 'great' },
                { date: '2026-02-10', mood: 3, label: 'okay' },
              ],
              period: '7d',
            },
          },
          {
            id: 'recent_notes',
            component: 'note_list',
            props: {
              title: 'Recent Notes',
              max_items: 5,
              notes: [
                {
                  id: '1',
                  title: 'Morning Reflection',
                  content:
                    'Today I woke up feeling energized. The morning run cleared my head and I feel ready to tackle the day with fresh perspective.',
                  tags: ['reflection', 'morning'],
                  mood: '\u2600\ufe0f',
                  created_at: '2026-02-10T08:00:00Z',
                  pinned: true,
                },
                {
                  id: '2',
                  title: 'Project Ideas',
                  content:
                    'Some ideas for the weekend project: build a habit tracker, try out the new React compiler, prototype the dashboard redesign.',
                  tags: ['ideas', 'projects'],
                  created_at: '2026-02-09T14:30:00Z',
                },
                {
                  id: '3',
                  title: 'Book Notes: Atomic Habits',
                  content:
                    'Key takeaways from chapter 3: make the habit obvious, attractive, easy, and satisfying. The compound effect of 1% daily improvement.',
                  tags: ['books', 'habits'],
                  created_at: '2026-02-08T20:00:00Z',
                },
                {
                  id: '4',
                  title: 'Weekly Review',
                  content:
                    'This week went well overall. Completed 3 major tasks, maintained workout routine. Need to improve sleep schedule.',
                  tags: ['review', 'weekly'],
                  mood: '\ud83d\udcaa',
                  created_at: '2026-02-07T18:00:00Z',
                },
              ],
            },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Calendar / Schedule App Schema
// ---------------------------------------------------------------------------

export const calendarSchema: UISchema = {
  version: '1.0',
  mode: 'calendar',
  persistent_chat: true,
  theme_hints: {
    accent_color: '#06b6d4',
  },
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'today',
            component: 'day_timeline',
            props: {
              title: "Today's Schedule",
              date: new Date().toISOString().slice(0, 10),
              events: [],
            },
          },
          {
            id: 'upcoming',
            component: 'upcoming_events',
            props: {
              title: 'Coming Up',
              events: [],
            },
          },
        ],
      },
      {
        id: 'week',
        component: 'week_view',
        props: {
          title: 'This Week',
          days: [],
        },
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Health / Wellness App Schema
// ---------------------------------------------------------------------------

export const healthSchema: UISchema = {
  version: '1.0',
  mode: 'health',
  persistent_chat: true,
  theme_hints: {
    accent_color: '#10b981',
  },
  layout: {
    type: 'stack',
    children: [
      {
        id: 'vitals',
        component: 'vitals_card',
        props: {
          title: "Today's Vitals",
          vitals: [
            {
              name: 'Heart Rate',
              value: 68,
              unit: 'bpm',
              icon: 'heart',
              status: 'normal',
              trend: 'stable',
            },
            {
              name: 'Blood Pressure',
              value: '120/80',
              unit: 'mmHg',
              icon: 'gauge',
              status: 'normal',
              trend: 'stable',
            },
            {
              name: 'Sleep',
              value: 7.5,
              unit: 'hours',
              icon: 'moon',
              status: 'normal',
              trend: 'up',
            },
            {
              name: 'Steps',
              value: '8,432',
              unit: 'steps',
              icon: 'footprints',
              status: 'normal',
              trend: 'up',
            },
          ],
        },
      },
      {
        type: 'row',
        children: [
          {
            id: 'sleep',
            component: 'sleep_chart',
            props: {
              title: 'Sleep This Week',
              period: '7d',
              data: [
                {
                  date: '2026-02-04',
                  hours: 7.2,
                  quality: 7,
                  bedtime: '23:15',
                  waketime: '06:27',
                  deep_sleep: 1.5,
                  rem_sleep: 1.8,
                  light_sleep: 3.9,
                },
                {
                  date: '2026-02-05',
                  hours: 6.8,
                  quality: 6,
                  bedtime: '23:45',
                  waketime: '06:33',
                  deep_sleep: 1.2,
                  rem_sleep: 1.6,
                  light_sleep: 4.0,
                },
                {
                  date: '2026-02-06',
                  hours: 8.1,
                  quality: 9,
                  bedtime: '22:30',
                  waketime: '06:36',
                  deep_sleep: 2.0,
                  rem_sleep: 2.1,
                  light_sleep: 4.0,
                },
                {
                  date: '2026-02-07',
                  hours: 7.5,
                  quality: 8,
                  bedtime: '23:00',
                  waketime: '06:30',
                  deep_sleep: 1.8,
                  rem_sleep: 1.9,
                  light_sleep: 3.8,
                },
                {
                  date: '2026-02-08',
                  hours: 6.5,
                  quality: 5,
                  bedtime: '00:15',
                  waketime: '06:45',
                  deep_sleep: 1.0,
                  rem_sleep: 1.5,
                  light_sleep: 4.0,
                },
                {
                  date: '2026-02-09',
                  hours: 8.5,
                  quality: 9,
                  bedtime: '22:00',
                  waketime: '06:30',
                  deep_sleep: 2.2,
                  rem_sleep: 2.3,
                  light_sleep: 4.0,
                },
                {
                  date: '2026-02-10',
                  hours: 7.5,
                  quality: 8,
                  bedtime: '22:45',
                  waketime: '06:15',
                  deep_sleep: 1.9,
                  rem_sleep: 1.8,
                  light_sleep: 3.8,
                },
              ],
            },
          },
          {
            id: 'habits',
            component: 'habit_grid',
            props: {
              title: 'Habit Tracker',
              period: '30d',
              habits: [
                {
                  name: 'Meditation',
                  icon: '\ud83e\uddd8',
                  data: Array.from({ length: 30 }, (_, i) => {
                    const d = new Date('2026-01-12')
                    d.setDate(d.getDate() + i)
                    return {
                      date: d.toISOString().split('T')[0],
                      completed: Math.random() > 0.3,
                    }
                  }),
                },
                {
                  name: 'Exercise',
                  icon: '\ud83c\udfcb\ufe0f',
                  data: Array.from({ length: 30 }, (_, i) => {
                    const d = new Date('2026-01-12')
                    d.setDate(d.getDate() + i)
                    return {
                      date: d.toISOString().split('T')[0],
                      completed: Math.random() > 0.25,
                    }
                  }),
                },
                {
                  name: 'Reading',
                  icon: '\ud83d\udcda',
                  data: Array.from({ length: 30 }, (_, i) => {
                    const d = new Date('2026-01-12')
                    d.setDate(d.getDate() + i)
                    return {
                      date: d.toISOString().split('T')[0],
                      completed: Math.random() > 0.4,
                    }
                  }),
                },
                {
                  name: 'Hydration',
                  icon: '\ud83d\udca7',
                  data: Array.from({ length: 30 }, (_, i) => {
                    const d = new Date('2026-01-12')
                    d.setDate(d.getDate() + i)
                    return {
                      date: d.toISOString().split('T')[0],
                      completed: Math.random() > 0.2,
                    }
                  }),
                },
              ],
            },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Finance App Schema
// ---------------------------------------------------------------------------

export const financeSchema: UISchema = {
  version: '1.0',
  mode: 'finance',
  persistent_chat: true,
  theme_hints: {
    accent_color: '#8b5cf6',
  },
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'budget',
            component: 'budget_overview',
            props: {
              title: 'February Budget',
              currency: 'USD',
              categories: [
                { name: 'Housing', spent: 1800, budget: 1800, icon: 'home', color: '#6366f1' },
                { name: 'Food & Dining', spent: 420, budget: 600, icon: 'food', color: '#f59e0b' },
                { name: 'Transportation', spent: 185, budget: 250, icon: 'car', color: '#06b6d4' },
                { name: 'Entertainment', spent: 95, budget: 150, icon: 'entertainment', color: '#ec4899' },
                { name: 'Health & Fitness', spent: 120, budget: 150, icon: 'health', color: '#10b981' },
                { name: 'Shopping', spent: 340, budget: 300, icon: 'shopping', color: '#ef4444' },
              ],
            },
          },
          {
            id: 'spending',
            component: 'spending_chart',
            props: {
              title: 'Spending Breakdown',
              chart_type: 'pie',
              currency: 'USD',
              data: [
                { label: 'Housing', amount: 1800, color: '#6366f1' },
                { label: 'Food', amount: 420, color: '#f59e0b' },
                { label: 'Transport', amount: 185, color: '#06b6d4' },
                { label: 'Entertainment', amount: 95, color: '#ec4899' },
                { label: 'Health', amount: 120, color: '#10b981' },
                { label: 'Shopping', amount: 340, color: '#ef4444' },
              ],
            },
          },
        ],
      },
      {
        id: 'transactions',
        component: 'transaction_list',
        props: {
          title: 'Recent Transactions',
          currency: 'USD',
          max_items: 8,
          transactions: [
            {
              id: 't1',
              description: 'Monthly Salary',
              amount: 5200,
              category: 'work',
              date: '2026-02-01',
              type: 'income',
              icon: 'work',
            },
            {
              id: 't2',
              description: 'Whole Foods Market',
              amount: 87.43,
              category: 'food',
              date: '2026-02-09',
              type: 'expense',
              icon: 'food',
            },
            {
              id: 't3',
              description: 'Netflix Subscription',
              amount: 15.99,
              category: 'entertainment',
              date: '2026-02-08',
              type: 'expense',
              icon: 'entertainment',
            },
            {
              id: 't4',
              description: 'Uber Ride',
              amount: 24.50,
              category: 'transport',
              date: '2026-02-08',
              type: 'expense',
              icon: 'car',
            },
            {
              id: 't5',
              description: 'Gym Membership',
              amount: 49.99,
              category: 'health',
              date: '2026-02-05',
              type: 'expense',
              icon: 'health',
            },
            {
              id: 't6',
              description: 'Freelance Payment',
              amount: 850,
              category: 'work',
              date: '2026-02-04',
              type: 'income',
              icon: 'work',
            },
            {
              id: 't7',
              description: 'Amazon - Electronics',
              amount: 129.99,
              category: 'shopping',
              date: '2026-02-03',
              type: 'expense',
              icon: 'shopping',
            },
            {
              id: 't8',
              description: 'Coffee Shop',
              amount: 6.75,
              category: 'food',
              date: '2026-02-02',
              type: 'expense',
              icon: 'food',
            },
          ],
        },
      },
    ],
  },
}
