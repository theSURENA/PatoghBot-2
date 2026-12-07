// Pro and Ultra prices remain unset until confirmed by the product owner.
const PLANS = {
  free: { id: 'free', name: 'رایگان', priceToman: 0, botMessagesPerDay: 100, commands: 5, timers: 1 },
  pro: { id: 'pro', name: 'پرو', priceToman: null, botMessagesPerDay: 1000, commands: 50, timers: 10 },
  ultra: { id: 'ultra', name: 'الترا', priceToman: null, botMessagesPerDay: 10000, commands: 500, timers: 50 },
};

const planOf = (id) => PLANS[id] || PLANS.free;

module.exports = { PLANS, planOf };
