import { useCallback, useState } from 'react';
import { patoghApi, requestApi } from '../api/client';
import { mapCommands, mapTimers } from '../api/real';
import { DEMO_CUSTOM_COMMANDS, DEMO_BUILTIN_COMMANDS, DEMO_TIMERS } from '../data/demoData';
import type { BuiltinCommand, ChatTimer, CustomCommand, UserSession } from '../types/patogh';
import { normalizeCommandTrigger } from '../utils/formatters';
import type { ToastItem } from './PatoghContext';

export function useStudioCommands(
  session: UserSession,
  showToast: (title: string, kind?: ToastItem['kind']) => void,
  appendAudit: (action: string) => void,
) {
  const [customCommands, setCustomCommands] = useState<CustomCommand[]>(DEMO_CUSTOM_COMMANDS);
  const [builtinCommands, setBuiltinCommands] = useState<BuiltinCommand[]>(DEMO_BUILTIN_COMMANDS);
  const [timers, setTimers] = useState<ChatTimer[]>(DEMO_TIMERS);

  const addCustomCommand = useCallback(
    async (
      triggerRaw: string,
      responseRaw: string,
      role: CustomCommand['role'],
      cooldownSec: number,
      minMessages = 0
    ) => {
      const trigger = normalizeCommandTrigger(triggerRaw);
      const response = responseRaw.trim();
      if (!trigger || !response) {
        showToast('نام دستور و متن پاسخ هر دو الزامی هستند.', 'error');
        return false;
      }
      const optimistic: CustomCommand = {
        id: `cmd-${Date.now()}`,
        trigger,
        response,
        enabled: true,
        cooldownSec: Math.max(3, cooldownSec),
        minMessages: Math.max(0, minMessages),
        role,
        usageCount: 0,
      };
      if (!session.isDemo) {
        const res = await patoghApi.createCommand({ trigger, response, cooldownSec, role, minMessages });
        if (res.ok && res.data?.item?.id) {
          setCustomCommands((prev) => [...mapCommands([res.data.item]), ...prev]);
          appendAudit(`دستور ${trigger} را ایجاد کرد`);
          showToast(`دستور ${trigger} ذخیره شد.`, 'success');
          return true;
        }
        showToast(res.error || 'ذخیره‌ی دستور روی سرور انجام نشد.', 'error');
        return false;
      }
      setCustomCommands((prev) => [optimistic, ...prev]);
      appendAudit(`دستور ${trigger} را ایجاد کرد`);
      showToast(`دستور ${trigger} ایجاد شد.`, 'success');
      return true;
    },
    [appendAudit, session.isDemo, showToast]
  );

  const updateCustomCommand = useCallback(
    async (id: string, patch: Partial<Omit<CustomCommand, 'id' | 'usageCount'>>) => {

      if (!session.isDemo) {
        const res = await patoghApi.updateCommand(id, patch);
        if (!res.ok || !res.data?.item?.id) {
          showToast(res.error || 'تغییرات ذخیره نشد.', 'error');
          return false;
        }
        patch = mapCommands([res.data.item])[0];
      }
      setCustomCommands((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                ...patch,
                ...(patch.trigger ? { trigger: normalizeCommandTrigger(patch.trigger) } : {}),
              }
            : c
        )
      );
      appendAudit('یک دستور سفارشی را ویرایش کرد');
      showToast('تغییرات دستور ذخیره شد.', 'success');
      return true;
    },
    [appendAudit, session.isDemo, showToast]
  );

  const toggleCustomCommand = useCallback(
    async (id: string) => {
      const target = customCommands.find((c) => c.id === id);
      if (!target) return;
      await updateCustomCommand(id, { enabled: !target.enabled });
    },
    [customCommands, updateCustomCommand]
  );

  const deleteCustomCommand = useCallback(
    async (id: string) => {
      if (!session.isDemo) {
        const res = await patoghApi.deleteCommand(id);
        if (!res.ok) return showToast(res.error || 'حذف انجام نشد.', 'error');
      }
      setCustomCommands((prev) => prev.filter((c) => c.id !== id));
      showToast('دستور حذف شد.', 'info');
    },
    [session.isDemo, showToast]
  );

  const toggleBuiltinCommand = useCallback(
    async (id: string) => {
      const target = builtinCommands.find((b) => b.id === id);
      if (!target) return;
      const nextEnabled = !target.enabled;
      if (!session.isDemo) {
        const result = await requestApi<any>('/api/commands/builtins/' + encodeURIComponent(id), {
          method: 'PUT', body: JSON.stringify({ enabled: nextEnabled }),
        });
        if (!result.ok) return showToast(result.error || 'دستور ذخیره نشد.', 'error');
      }
      setBuiltinCommands((prev) =>
        prev.map((b) => (b.id === id ? { ...b, enabled: nextEnabled } : b))
      );

      showToast(`${target.trigger} ${nextEnabled ? 'فعال' : 'غیرفعال'} شد.`, 'info');
    },
    [builtinCommands, session.isDemo, showToast]
  );

  const updateBuiltinCommand = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<BuiltinCommand, 'role' | 'trigger' | 'description' | 'sampleReply' | 'enabled' | 'cooldownSec' | 'minMessages'>
      >
    ) => {
      const normalizedTrigger = patch.trigger ? normalizeCommandTrigger(patch.trigger) : undefined;
      if (!session.isDemo) {
        const result = await requestApi<any>('/api/commands/builtins/' + encodeURIComponent(id), {
          method: 'PUT', body: JSON.stringify({ cooldown_sec: patch.cooldownSec, required_role: patch.role === 'everyone' ? 'all' : patch.role }),
        });
        if (!result.ok || result.data?.item?.key !== id) {
          showToast(result.error || 'دستور ذخیره نشد.', 'error');
          return false;
        }
        patch = { role: result.data.item.required_role, cooldownSec: result.data.item.cooldown_sec };
      }
      setBuiltinCommands((prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                ...patch,
                ...(normalizedTrigger ? { trigger: normalizedTrigger } : {}),
              }
            : b
        )
      );

      appendAudit('یک دستور پیش‌فرض فارسی را ویرایش کرد');
      showToast('دستور پیش‌فرض به‌روزرسانی شد.', 'success');
      return true;
    },
    [appendAudit, session.isDemo, showToast]
  );

  const addTimer = useCallback(
    async (timerInput: Omit<ChatTimer, 'id'>) => {
      if (!timerInput.name.trim() || !timerInput.message.trim()) {
        showToast('عنوان و متن پیام تایمر الزامی است.', 'error');
        return false;
      }
      const created: ChatTimer = { ...timerInput, id: `tm-${Date.now()}`, lastSent: 'جدید' };
      if (!session.isDemo) {
        const res = await patoghApi.createTimer(timerInput);
        if (res.ok && res.data?.item?.id) {
          setTimers((prev) => [...mapTimers([res.data.item]), ...prev]);
          showToast('تایمر جدید ثبت شد.', 'success');
          return true;
        }
        showToast(res.error || 'ثبت تایمر روی سرور انجام نشد.', 'error');
        return false;
      }
      setTimers((prev) => [created, ...prev]);
      showToast('تایمر جدید اضافه شد.', 'success');
      return true;
    },
    [session.isDemo, showToast]
  );

  const updateTimer = useCallback(
    async (id: string, patch: Partial<Omit<ChatTimer, 'id'>>) => {
      if (!session.isDemo) {
        const res = await patoghApi.updateTimer(id, patch);
        if (!res.ok || !res.data?.item?.id) {
          showToast(res.error || 'تغییرات ذخیره نشد.', 'error');
          return false;
        }
        patch = mapTimers([res.data.item])[0];
      }
      setTimers((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      appendAudit('تنظیمات یک تایمر را ویرایش کرد');
      showToast('تغییرات تایمر ذخیره شد.', 'success');
      return true;
    },
    [appendAudit, session.isDemo, showToast]
  );

  const toggleTimer = useCallback(
    async (id: string) => {
      const target = timers.find((t) => t.id === id);
      if (!target) return;
      await updateTimer(id, { enabled: !target.enabled });
    },
    [updateTimer, timers]
  );

  const deleteTimer = useCallback(
    async (id: string) => {
      if (!session.isDemo) {
        const res = await patoghApi.deleteTimer(id);
        if (!res.ok) return showToast(res.error || 'حذف انجام نشد.', 'error');
      }
      setTimers((prev) => prev.filter((t) => t.id !== id));
      showToast('تایمر حذف شد.', 'info');
    },
    [session.isDemo, showToast]
  );

  return {
    customCommands, setCustomCommands, builtinCommands, setBuiltinCommands, timers, setTimers,
    addCustomCommand,
    updateCustomCommand,
    toggleCustomCommand,
    deleteCustomCommand,
    toggleBuiltinCommand,
    updateBuiltinCommand,
    addTimer,
    updateTimer,
    toggleTimer,
    deleteTimer,
  };
}
