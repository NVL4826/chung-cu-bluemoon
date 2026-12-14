import { expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

type User = ReturnType<typeof userEvent.setup>;

/**
 * Chọn option trong AntD Select: bấm combobox rồi bấm phần tử option thật
 * (.ant-select-item-option, khớp theo title = text hiển thị). Lưu ý: phần tử
 * role="option" của AntD chỉ là listbox ẩn cho screen-reader, bấm vào không chọn.
 */
export async function pickFromCombobox(user: User, control: HTMLElement, optionText: string): Promise<void> {
  await user.click(control);
  let target: Element | undefined;
  await waitFor(() => {
    // Bỏ qua option thuộc dropdown đang đóng (leave/hidden, pointer-events: none)
    // của lần chọn trước còn sót trong DOM.
    target = [...document.querySelectorAll('.ant-select-item-option')]
      .filter((el) => el.getAttribute('title') === optionText)
      .find((el) => {
        const dropdown = el.closest('.ant-select-dropdown');
        return dropdown
          && !dropdown.className.includes('leave')
          && !dropdown.className.includes('hidden')
          && getComputedStyle(el).pointerEvents !== 'none';
      });
    expect(target, `option "${optionText}" trong dropdown`).toBeTruthy();
  });
  await user.click(target as Element);
}

/** Như pickFromCombobox nhưng tìm combobox theo label/aria-label của field. */
export async function pickByLabel(
  user: User,
  label: string,
  optionText: string,
  container: { getByLabelText: (text: string) => HTMLElement } = screen,
): Promise<void> {
  await pickFromCombobox(user, container.getByLabelText(label), optionText);
}
