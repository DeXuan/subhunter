import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../../components/Toast';
import CalibrationPage from '../CalibrationPage';

const VALID_SET = {
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  source: 'alipay',
  annotations: [
    {
      merchant: '爱奇艺',
      predicted: true,
      confidence: 0.89,
      actual: true,
      amounts: [25, 25],
      lastDate: '2024-03-15',
    },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <CalibrationPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

function importSet() {
  fireEvent.change(screen.getByLabelText('标注集 JSON'), {
    target: { value: JSON.stringify(VALID_SET) },
  });
  fireEvent.click(screen.getByRole('button', { name: '导入到工作台' }));
}

describe('CalibrationPage', () => {
  it('初始状态展示校准工作流与空回测提示', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: '校准工作台' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /导入真实账单/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '标注进度' })).toHaveTextContent('已标注 0 / 0');
    expect(screen.getByText(/还没有已标注的记录/)).toBeInTheDocument();
  });

  it('导入标注集后渲染标注与混淆矩阵', () => {
    renderPage();
    importSet();

    expect(screen.getByText('爱奇艺')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '标注进度' })).toHaveTextContent('已标注 1 / 1');
    expect(screen.getByText('TP · 真阳性').parentElement).toHaveTextContent('1');
    expect(screen.getByText('查准率 · 预测为订阅中有多少是真的').parentElement).toHaveTextContent(
      '100.0%',
    );
  });

  it('标注「不是订阅」后指标变化，再次点击可取消', () => {
    renderPage();
    importSet();

    fireEvent.click(screen.getByRole('button', { name: '不是订阅' }));
    expect(screen.getByRole('group', { name: '标注进度' })).toHaveTextContent('人工修正 1 条');
    expect(screen.getByText('查准率 · 预测为订阅中有多少是真的').parentElement).toHaveTextContent(
      '0.0%',
    );

    fireEvent.click(screen.getByRole('button', { name: '不是订阅' }));
    expect(screen.getByRole('group', { name: '标注进度' })).toHaveTextContent('已标注 0 / 1');
    expect(screen.getByText(/还没有已标注的记录/)).toBeInTheDocument();
  });

  it('调整 confirm 阈值后实时指标随之更新', () => {
    renderPage();
    importSet();

    fireEvent.change(screen.getByLabelText('确认阈值 confirm'), { target: { value: '0.9' } });
    expect(screen.getByLabelText('高置信阈值 high')).toHaveValue('0.91');
    expect(screen.getByText('查准率 · 预测为订阅中有多少是真的').parentElement).toHaveTextContent(
      '0.0%',
    );
    expect(screen.getByText(/当前参数：Precision/)).toBeInTheDocument();
  });
});
