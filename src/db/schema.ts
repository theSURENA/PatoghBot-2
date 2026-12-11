import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Linked users table (legacy schema, not used at runtime)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  channelId: bigint('channel_id', { mode: 'number' }),
  createdAt: timestamp('created_at').defaultNow(),
});

// PatoghBot channels
export const channels = pgTable('channels', {
  id: bigint('id', { mode: 'number' }).primaryKey(),
  slug: text('slug').notNull(),
  username: text('username').notNull(),
  plan: text('plan').notNull().default('free'),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  tokenExpiresAt: bigint('token_expires_at', { mode: 'number' }),
  settings: text('settings').notNull().default('{}'),
  scopes: text('scopes'),
  chatroomId: bigint('chatroom_id', { mode: 'number' }),
  avatarUrl: text('avatar_url'),
  followersCount: integer('followers_count').notNull().default(0),
  ownerUid: text('owner_uid').references(() => users.uid, { onDelete: 'set null' }),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const botAccount = pgTable('bot_account', {
  id: integer('id').primaryKey(),
  kickUserId: bigint('kick_user_id', { mode: 'number' }).notNull(),
  username: text('username').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  tokenExpiresAt: bigint('token_expires_at', { mode: 'number' }),
  scopes: text('scopes'),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const sessions = pgTable('sessions', {
  token: text('token').primaryKey(),
  channelId: bigint('channel_id', { mode: 'number' })
    .notNull()
    .references(() => channels.id, { onDelete: 'cascade' }),
  role: text('role').notNull().default('owner'),
  kickUserId: bigint('kick_user_id', { mode: 'number' }),
  expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
});

export const moderators = pgTable(
  'moderators',
  {
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    kickUserId: bigint('kick_user_id', { mode: 'number' }).notNull(),
    username: text('username').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    tokenExpiresAt: bigint('token_expires_at', { mode: 'number' }),
    telegramUserId: text('telegram_user_id'),
    telegramLinkedAt: bigint('telegram_linked_at', { mode: 'number' }),
    addedAt: bigint('added_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.channelId, table.kickUserId] }),
    index('moderators_tg_user_idx').on(table.telegramUserId),
  ]
);

export const channelViewers = pgTable(
  'channel_viewers',
  {
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    kickUserId: bigint('kick_user_id', { mode: 'number' }).notNull(),
    username: text('username').notNull(),
    color: text('color'),
    points: integer('points').notNull().default(0),
    experience: integer('experience').notNull().default(0),
    streakDays: integer('streak_days').notNull().default(0),
    streakDay: text('streak_day'),
    watchTickets: integer('watch_tickets').notNull().default(0),
    watchMinutes: integer('watch_minutes').notNull().default(0),
    watchProgressMs: integer('watch_progress_ms').notNull().default(0),
    firstSeen: bigint('first_seen', { mode: 'number' }).notNull(),
    lastSeen: bigint('last_seen', { mode: 'number' }).notNull(),
    returnedAt: bigint('returned_at', { mode: 'number' }),
  },
  (table) => [
    primaryKey({ columns: [table.channelId, table.kickUserId] }),
    index('channel_viewers_points_idx').on(table.channelId, table.points),
  ]
);

export const pointTransactions = pgTable(
  'point_transactions',
  {
    id: serial('id').primaryKey(),
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    kickUserId: bigint('kick_user_id', { mode: 'number' }).notNull(),
    delta: integer('delta').notNull(),
    type: text('type').notNull(),
    note: text('note').notNull().default(''),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('point_transactions_user_idx').on(table.channelId, table.kickUserId),
  ]
);

export const rewardItems = pgTable(
  'reward_items',
  {
    id: serial('id').primaryKey(),
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    costPoints: integer('cost_points').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('reward_items_channel_idx').on(table.channelId, table.enabled)]
);

export const rewardRedemptions = pgTable(
  'reward_redemptions',
  {
    id: serial('id').primaryKey(),
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    rewardId: integer('reward_id').notNull(),
    kickUserId: bigint('kick_user_id', { mode: 'number' }).notNull(),
    username: text('username').notNull(),
    rewardName: text('reward_name').notNull(),
    costPoints: integer('cost_points').notNull(),
    status: text('status').notNull().default('pending'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('reward_redemptions_channel_idx').on(table.channelId)]
);

export const commands = pgTable(
  'commands',
  {
    id: serial('id').primaryKey(),
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    response: text('response').notNull(),
    aliases: text('aliases').notNull().default('[]'),
    enabled: boolean('enabled').notNull().default(true),
    cooldownSec: integer('cooldown_sec').notNull().default(10),
    userCooldownSec: integer('user_cooldown_sec').notNull().default(0),
    requiredRole: text('required_role').notNull().default('all'),
    liveOnly: boolean('live_only').notNull().default(false),
    uses: integer('uses').notNull().default(0),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    uniqueIndex('commands_channel_name_uidx').on(table.channelId, table.name),
  ]
);

export const timers = pgTable('timers', {
  id: serial('id').primaryKey(),
  channelId: bigint('channel_id', { mode: 'number' })
    .notNull()
    .references(() => channels.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  message: text('message').notNull(),
  intervalSec: integer('interval_sec').notNull().default(900),
  enabled: boolean('enabled').notNull().default(true),
  lastSent: bigint('last_sent', { mode: 'number' }).notNull().default(0),
});

export const donations = pgTable(
  'donations',
  {
    id: serial('id').primaryKey(),
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    donor: text('donor').notNull(),
    amount: integer('amount').notNull(),
    message: text('message'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    uniqueIndex('donations_channel_external_uidx').on(
      table.channelId,
      table.externalId
    ),
  ]
);

export const events = pgTable(
  'events',
  {
    id: serial('id').primaryKey(),
    channelId: bigint('channel_id', { mode: 'number' })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    username: text('username'),
    amount: integer('amount').notNull().default(0),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('events_channel_type_idx').on(
      table.channelId,
      table.type,
      table.createdAt
    ),
  ]
);

export const songs = pgTable('songs', {
  id: serial('id').primaryKey(),
  channelId: bigint('channel_id', { mode: 'number' })
    .notNull()
    .references(() => channels.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  requestedBy: text('requested_by'),
  status: text('status').notNull().default('queued'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const liveState = pgTable('live_state', {
  channelId: bigint('channel_id', { mode: 'number' })
    .primaryKey()
    .references(() => channels.id, { onDelete: 'cascade' }),
  isLive: boolean('is_live').notNull().default(false),
  title: text('title'),
  categoryId: bigint('category_id', { mode: 'number' }),
  categoryName: text('category_name'),
  categoryThumb: text('category_thumb'),
  viewers: integer('viewers').notNull().default(0),
  startedAt: bigint('started_at', { mode: 'number' }),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(0),
});

export const telegramLinks = pgTable(
  'telegram_links',
  {
    channelId: bigint('channel_id', { mode: 'number' })
      .primaryKey()
      .references(() => channels.id, { onDelete: 'cascade' }),
    chatId: text('chat_id').notNull().unique(),
    ownerTgUserId: text('owner_tg_user_id'),
    linkedAt: bigint('linked_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('telegram_links_owner_tg_idx').on(table.ownerTgUserId)]
);

export const donofaKeys = pgTable('donofa_keys', {
  channelId: bigint('channel_id', { mode: 'number' })
    .primaryKey()
    .references(() => channels.id, { onDelete: 'cascade' }),
  apiKey: text('api_key').notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const donationSettings = pgTable('donation_settings', {
  channelId: bigint('channel_id', { mode: 'number' })
    .primaryKey()
    .references(() => channels.id, { onDelete: 'cascade' }),
  goalTitle: text('goal_title'),
  goalTarget: integer('goal_target').notNull().default(0),
  thanksText: text('thanks_text').notNull().default(''),
  minAlertAmount: integer('min_alert_amount').notNull().default(0),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const globalFeatureFlags = pgTable('global_feature_flags', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull().default(''),
  enabled: boolean('enabled').notNull().default(true),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const globalCommands = pgTable('global_commands', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  response: text('response').notNull(),
  aliases: text('aliases').notNull().default('[]'),
  enabled: boolean('enabled').notNull().default(true),
  cooldownSec: integer('cooldown_sec').notNull().default(10),
  requiredRole: text('required_role').notNull().default('all'),
  uses: integer('uses').notNull().default(0),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const planConfigs = pgTable('plan_configs', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  priceToman: integer('price_toman'),
  botMessagesPerDay: integer('bot_messages_per_day').notNull(),
  maxCommands: integer('max_commands').notNull(),
  maxTimers: integer('max_timers').notNull(),
  features: text('features').notNull().default('[]'),
  description: text('description').notNull().default(''),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const helpArticles = pgTable('help_articles', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull().default('عمومی'),
  keywords: text('keywords').notNull().default(''),
  content: text('content').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const supportQuestions = pgTable(
  'support_questions',
  {
    id: serial('id').primaryKey(),
    channelId: bigint('channel_id', { mode: 'number' }),
    askerName: text('asker_name').notNull().default('کاربر'),
    source: text('source').notNull().default('support'),
    question: text('question').notNull(),
    status: text('status').notNull().default('open'),
    adminAnswer: text('admin_answer'),
    articleId: integer('article_id'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    answeredAt: bigint('answered_at', { mode: 'number' }),
  },
  (table) => [index('support_questions_status_idx').on(table.status)]
);

export const adminAuditLogs = pgTable('admin_audit_logs', {
  id: serial('id').primaryKey(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target'),
  details: text('details'),
  ip: text('ip'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const apiMetrics = pgTable('api_metrics', {
  day: text('day').primaryKey(),
  totalRequests: integer('total_requests').notNull().default(0),
  apiRequests: integer('api_requests').notNull().default(0),
  tgRequests: integer('tg_requests').notNull().default(0),
  webhookRequests: integer('webhook_requests').notNull().default(0),
  authRequests: integer('auth_requests').notNull().default(0),
  adminRequests: integer('admin_requests').notNull().default(0),
  errorRequests: integer('error_requests').notNull().default(0),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(0),
});

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  channels: many(channels),
}));

export const channelsRelations = relations(channels, ({ one, many }) => ({
  owner: one(users, {
    fields: [channels.ownerUid],
    references: [users.uid],
  }),
  sessions: many(sessions),
  moderators: many(moderators),
  viewers: many(channelViewers),
  commands: many(commands),
  timers: many(timers),
  donations: many(donations),
  events: many(events),
  songs: many(songs),
  rewardItems: many(rewardItems),
  rewardRedemptions: many(rewardRedemptions),
  liveState: one(liveState, {
    fields: [channels.id],
    references: [liveState.channelId],
  }),
  telegramLink: one(telegramLinks, {
    fields: [channels.id],
    references: [telegramLinks.channelId],
  }),
  donofaKey: one(donofaKeys, {
    fields: [channels.id],
    references: [donofaKeys.channelId],
  }),
  donationSetting: one(donationSettings, {
    fields: [channels.id],
    references: [donationSettings.channelId],
  }),
}));

export const commandsRelations = relations(commands, ({ one }) => ({
  channel: one(channels, {
    fields: [commands.channelId],
    references: [channels.id],
  }),
}));

export const donationsRelations = relations(donations, ({ one }) => ({
  channel: one(channels, {
    fields: [donations.channelId],
    references: [channels.id],
  }),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  channel: one(channels, {
    fields: [events.channelId],
    references: [channels.id],
  }),
}));
