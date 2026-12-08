import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Subscription } from '../../types';
import EditSubscriptionDialog from '../EditSubscriptionDialog';

const SUBSCRIPTION: Subscription = {
  id: 'sub-1',
  name: '爱奇艺',
  merchant: '爱奇艺',
  amount: 25,
  cycle: 'monthly',
  confidence: 0.9,
  nextChargeDate: '2026-12-15',
  status: 'active',
  category: '影音娱乐',
  paymentMethod: '支付宝',
  notes: '家庭共享',
};

interface RenderOptions {
  open?: boolean;
  subscription?: Subscription | null;
  onSave?: (id: string, patch: Partial<Subscription>) => Promise<void>;
}

function renderDialog(options: RenderOptions = {}) {
  const onSave = vi.fn<(id: string, patch: Partial<Subscription>) => Promise<void>>(
    options.onSave ?? (async () => undefined),
  );
  const onCancel = vi.fn();
  const view = render(
    <EditSubscriptionDialog
      open={options.open ?? true}
      subscription={options.subscription === undefined ? SUBSCRIPTION : options.subscription}
      onSave={onSave}
      onCancel={onCancel}
    />,
  );
  return { onSave, onCancel, ...view };
}

describe('EditSubscriptionDialog', () => {
  it('打开时预填当前订阅字段', () => {
    renderDialog();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('名称')).toHaveValue('爱奇艺');
    expect(screen.getByLabelText('金额（元）')).toHaveValue(25);
    expect(screen.getByLabelText('扣款周期')).toHaveValue('monthly');
    expect(screen.getByLabelText('下次扣款日期')).toHaveValue('2026-12-15');
    expect(screen.getByLabelText('状态')).toHaveValue('active');
    expect(screen.getByLabelText('分类')).toHaveValue('影音娱乐');
    expect(screen.getByLabelText('支付方式')).toHaveValue('支付宝');
    expect(screen.getByLabelText(/备注/)).toHaveValue('家庭共享');
  });

  it('closed 时不渲染', () => {
    renderDialog({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('必填校验失败时显示错误且不提交、不关闭', () => {
    const { onSave, onCancel } = renderDialog();
    fireEvent.change(screen.getByLabelText('名称'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('金额（元）'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    expect(screen.getByText('请输入订阅名称')).toBeInTheDocument();
    expect(screen.getByText('金额必须是大于 0 的数字')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('备注超过 200 字时提示错误', () => {
    const { onSave } = renderDialog();
    fireEvent.change(screen.getByLabelText(/备注/), { target: { value: '字'.repeat(201) } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(screen.getByText('备注不能超过 200 个字符')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('提交时把完整 patch 交给 onSave', async () => {
    const { onSave, onCancel } = renderDialog();
    fireEvent.change(screen.getByLabelText('金额（元）'), { target: { value: '30.5' } });
    fireEvent.change(screen.getByLabelText('扣款周期'), { target: { value: 'yearly' } });
    fireEvent.change(screen.getByLabelText('下次扣款日期'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('状态'), { target: { value: 'canceled' } });
    fireEvent.change(screen.getByLabelText('分类'), { target: { value: '音乐' } });
    fireEvent.change(screen.getByLabelText('支付方式'), { target: { value: '微信' } });
    fireEvent.change(screen.getByLabelText(/备注/), { target: { value: '  升级年付  ' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [id, patch] = onSave.mock.calls[0];
    expect(id).toBe('sub-1');
    expect(patch).toMatchObject({
      name: '爱奇艺',
      amount: 30.5,
      cycle: 'yearly',
      nextChargeDate: '2026-12-20',
      status: 'canceled',
      category: '音乐',
      paymentMethod: '微信',
      notes: '升级年付',
    });
    expect(typeof patch.updatedAt).toBe('string');
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('清空可选字段时 patch 为 undefined', async () => {
    const { onSave } = renderDialog();
    fireEvent.change(screen.getByLabelText('分类'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('支付方式'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/备注/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('下次扣款日期'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [, patch] = onSave.mock.calls[0];
    expect(patch.category).toBeUndefined();
    expect(patch.paymentMethod).toBeUndefined();
    expect(patch.notes).toBeUndefined();
    expect(patch.nextChargeDate).toBeUndefined();
  });

  it('保存失败时显示错误并保持弹窗打开', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('本地存储不可用'));
    renderDialog({ onSave });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    expect(await screen.findByText('本地存储不可用')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});