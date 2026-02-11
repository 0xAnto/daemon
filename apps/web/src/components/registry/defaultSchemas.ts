import type { UISchema } from './DynamicRenderer'

// ---------------------------------------------------------------------------
// Fitness Dashboard Schema
// ---------------------------------------------------------------------------

export const fitnessSchema: UISchema = {
  version: '1.0',
  mode: 'fitness',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'workouts_week',
            component: 'metric_card',
            props: {
              title: 'Workouts This Week',
              icon: 'activity',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'total_distance',
            component: 'metric_card',
            props: {
              title: 'Distance (km)',
              icon: 'map-pin',
              format: 'distance',
              value: 0,
            },
          },
          {
            id: 'total_duration',
            component: 'metric_card',
            props: {
              title: 'Active Minutes',
              icon: 'clock',
              format: 'duration',
              value: 0,
            },
          },
          {
            id: 'streak',
            component: 'metric_card',
            props: {
              title: 'Streak',
              icon: 'flame',
              format: 'number',
              value: 0,
              subtitle: 'days',
            },
          },
        ],
      },
      {
        type: 'row',
        children: [
          {
            id: 'progress',
            component: 'line_chart',
            props: {
              title: 'Activity Trend',
              x_axis: 'date',
              y_axis: 'duration_minutes',
              color: '#4c6ef5',
              show_dots: true,
              data: [],
            },
          },
          {
            id: 'recent_workouts',
            component: 'workout_log',
            props: {
              title: 'Recent Workouts',
              max_items: 5,
              workouts: [],
            },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Chat-Only Schema (no dashboard panels)
// ---------------------------------------------------------------------------

export const chatSchema: UISchema = {
  version: '1.0',
  mode: 'chat',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [],
  },
}

// ---------------------------------------------------------------------------
// Notes / Journal Schema
// ---------------------------------------------------------------------------

export const notesSchema: UISchema = {
  version: '1.0',
  mode: 'notes',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'total_entries',
            component: 'metric_card',
            props: {
              title: 'Total Entries',
              icon: 'bar-chart',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'streak_days',
            component: 'metric_card',
            props: {
              title: 'Writing Streak',
              icon: 'flame',
              format: 'number',
              value: 0,
              subtitle: 'days',
            },
          },
          {
            id: 'this_week',
            component: 'metric_card',
            props: {
              title: 'This Week',
              icon: 'calendar',
              format: 'number',
              value: 0,
            },
          },
        ],
      },
      {
        type: 'split',
        props: { ratio: '2:1' },
        children: [
          {
            id: 'recent_entries',
            component: 'activity_feed',
            props: {
              title: 'Recent Entries',
              items: [],
              max_items: 10,
            },
          },
          {
            id: 'writing_goals',
            component: 'goal_tracker',
            props: {
              title: 'Goals',
              goals: [
                {
                  label: 'Weekly entries',
                  current: 0,
                  target: 5,
                  unit: 'entries',
                  icon: 'target',
                },
                {
                  label: 'Monthly streak',
                  current: 0,
                  target: 30,
                  unit: 'days',
                  icon: 'flame',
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
// Calendar / Scheduling Schema
// ---------------------------------------------------------------------------

export const calendarSchema: UISchema = {
  version: '1.0',
  mode: 'calendar',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'events_today',
            component: 'metric_card',
            props: {
              title: 'Events Today',
              icon: 'calendar',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'events_week',
            component: 'metric_card',
            props: {
              title: 'This Week',
              icon: 'activity',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'free_hours',
            component: 'metric_card',
            props: {
              title: 'Free Hours Today',
              icon: 'clock',
              format: 'number',
              value: 0,
            },
          },
        ],
      },
      {
        type: 'split',
        props: { ratio: '3:2' },
        children: [
          {
            id: 'upcoming_events',
            component: 'data_table',
            props: {
              title: 'Upcoming Events',
              columns: [
                { key: 'time', label: 'Time' },
                { key: 'title', label: 'Event' },
                { key: 'duration', label: 'Duration', format: 'duration' },
                { key: 'location', label: 'Location' },
              ],
              rows: [],
            },
          },
          {
            id: 'today_checklist',
            component: 'checklist',
            props: {
              title: "Today's Tasks",
              items: [],
            },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Learning Schema
// ---------------------------------------------------------------------------

export const learningSchema: UISchema = {
  version: '1.0',
  mode: 'learning',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'sessions_week',
            component: 'metric_card',
            props: {
              title: 'Sessions This Week',
              icon: 'activity',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'total_sessions',
            component: 'metric_card',
            props: {
              title: 'Total Sessions',
              icon: 'bar-chart',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'total_hours',
            component: 'metric_card',
            props: {
              title: 'Total Hours',
              icon: 'clock',
              format: 'number',
              value: 0,
            },
          },
        ],
      },
      {
        type: 'row',
        children: [
          {
            id: 'practice_trend',
            component: 'line_chart',
            props: {
              title: 'Practice Trend',
              x_axis: 'date',
              y_axis: 'duration_minutes',
              color: '#818cf8',
              show_dots: true,
              data: [],
            },
          },
          {
            id: 'recent_practice',
            component: 'activity_feed',
            props: {
              title: 'Recent Practice',
              items: [],
              max_items: 8,
            },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Reminders Schema
// ---------------------------------------------------------------------------

export const remindersSchema: UISchema = {
  version: '1.0',
  mode: 'reminders',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'pending_count',
            component: 'metric_card',
            props: {
              title: 'Pending',
              icon: 'clock',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'overdue_count',
            component: 'metric_card',
            props: {
              title: 'Overdue',
              icon: 'alert-circle',
              format: 'number',
              value: 0,
              color: '#ef4444',
            },
          },
          {
            id: 'completed_week',
            component: 'metric_card',
            props: {
              title: 'Completed This Week',
              icon: 'check-circle',
              format: 'number',
              value: 0,
            },
          },
        ],
      },
      {
        type: 'split',
        props: { ratio: '3:2' },
        children: [
          {
            id: 'upcoming_reminders',
            component: 'upcoming_events',
            props: {
              title: 'Upcoming Reminders',
              events: [],
            },
          },
          {
            id: 'pending_checklist',
            component: 'checklist',
            props: {
              title: 'Pending Tasks',
              items: [],
            },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Habits Schema
// ---------------------------------------------------------------------------

export const habitsSchema: UISchema = {
  version: '1.0',
  mode: 'habits',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'active_habits',
            component: 'metric_card',
            props: {
              title: 'Active Habits',
              icon: 'target',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'best_streak',
            component: 'metric_card',
            props: {
              title: 'Best Streak',
              icon: 'flame',
              format: 'number',
              value: 0,
              subtitle: 'days',
            },
          },
          {
            id: 'done_today',
            component: 'metric_card',
            props: {
              title: 'Done Today',
              icon: 'check-circle',
              format: 'number',
              value: 0,
            },
          },
        ],
      },
      {
        id: 'habit_tracker',
        component: 'habit_grid',
        props: {
          title: 'Habit Tracker',
          habits: [],
          period: '30d',
        },
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// General Overview Dashboard Schema
// ---------------------------------------------------------------------------

export const dashboardSchema: UISchema = {
  version: '1.0',
  mode: 'dashboard',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'conversations',
            component: 'metric_card',
            props: {
              title: 'Conversations',
              icon: 'activity',
              format: 'number',
              value: 0,
              trend: { value: 12, label: 'vs last week' },
            },
          },
          {
            id: 'memories',
            component: 'metric_card',
            props: {
              title: 'Memories',
              icon: 'star',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'skills_active',
            component: 'metric_card',
            props: {
              title: 'Active Skills',
              icon: 'zap',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'uptime',
            component: 'metric_card',
            props: {
              title: 'Uptime',
              icon: 'heart',
              format: 'percentage',
              value: 99.9,
              color: '#22c55e',
            },
          },
        ],
      },
      {
        type: 'split',
        props: { ratio: '3:2' },
        children: [
          {
            type: 'stack',
            children: [
              {
                id: 'activity_chart',
                component: 'line_chart',
                props: {
                  title: 'Daily Activity',
                  x_axis: 'date',
                  y_axis: 'messages',
                  color: '#5c7cfa',
                  show_grid: true,
                  data: [],
                },
              },
              {
                id: 'skill_stats',
                component: 'stat_grid',
                props: {
                  title: 'Skill Usage',
                  columns: 3,
                  stats: [
                    { label: 'Fitness', value: 0, icon: 'dumbbell', color: '#22c55e' },
                    { label: 'Notes', value: 0, icon: 'star', color: '#f59e0b' },
                    { label: 'Calendar', value: 0, icon: 'calendar', color: '#5c7cfa' },
                  ],
                },
              },
            ],
          },
          {
            id: 'recent_activity',
            component: 'activity_feed',
            props: {
              title: 'Recent Activity',
              items: [],
              max_items: 8,
            },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Schema lookup by mode
// ---------------------------------------------------------------------------

const schemaMap: Record<string, UISchema> = {
  fitness: fitnessSchema,
  chat: chatSchema,
  notes: notesSchema,
  calendar: calendarSchema,
  learning: learningSchema,
  reminders: remindersSchema,
  habits: habitsSchema,
  dashboard: dashboardSchema,
}

export function getSchemaByMode(mode: string): UISchema | undefined {
  return schemaMap[mode]
}

export function getAvailableModes(): string[] {
  return Object.keys(schemaMap)
}
