import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./notification.repository";
import { listMyNotifications, notify, notifyMany } from "./notification.service";

vi.mock("./notification.repository", () => ({
  countUnread: vi.fn(),
  createNotification: vi.fn(),
  listForUser: vi.fn(),
  markAllRead: vi.fn(),
  markRead: vi.fn(),
}));

const mocked = vi.mocked(repository);

const user: AuthenticatedUser = {
  displayName: "Siswa",
  email: "s@sekolah.id",
  id: "u-1",
  role: "STUDENT",
  status: "ACTIVE",
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("notify", () => {
  it("passes the dedupe key so integration hooks are idempotent", async () => {
    mocked.createNotification.mockResolvedValue(null);
    await notify({
      dedupeKey: "assignment-due:a1",
      title: "Due soon",
      type: "ASSIGNMENT_DUE",
      userId: "u-1",
    });
    expect(mocked.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        dedupeKey: "assignment-due:a1",
        type: "ASSIGNMENT_DUE",
        userId: "u-1",
      }),
    );
  });
});

describe("notifyMany", () => {
  it("fans out to every recipient", async () => {
    mocked.createNotification.mockResolvedValue(null);
    await notifyMany(["u-1", "u-2", "u-3"], { title: "Announcement", type: "ANNOUNCEMENT" });
    expect(mocked.createNotification).toHaveBeenCalledTimes(3);
  });
});

describe("listMyNotifications", () => {
  it("returns dtos plus the unread count", async () => {
    mocked.listForUser.mockResolvedValue([
      {
        body: null,
        createdAt: new Date(0),
        id: "n1",
        linkUrl: null,
        readAt: null,
        title: "Hi",
        type: "GENERIC",
        userId: "u-1",
      },
    ]);
    mocked.countUnread.mockResolvedValue(1);
    const result = await listMyNotifications(user, false);
    expect(result.unreadCount).toBe(1);
    expect(result.notifications[0]).toMatchObject({ id: "n1", read: false });
  });
});
