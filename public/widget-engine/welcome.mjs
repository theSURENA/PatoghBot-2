// W00 is a user-authored static banner. Only the demo and marked tests supply sample events.
export const welcome = {
  id: 'W00',
  title: 'پیام خوشامد',
  category: 'پیام‌ها',
  phase: 0,
  width: 640,
  height: 200,
  portrait: [400, 240],
  fields: {
    title: ['به پاتوق خوش اومدی!', 64],
    subtitle: ['خوشحالیم که اینجایی', 100],
  },
  render(config, event, format) {
    return {
      title: format(config.title),
      subtitle: format(event?.message || config.subtitle),
      empty: !(config.title.trim() || config.subtitle.trim() || event?.message),
      emptyLabel: 'هنوز پیامی نداریم',
    };
  },
};
