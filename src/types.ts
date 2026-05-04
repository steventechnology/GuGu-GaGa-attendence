/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Member {
  id: string;
  name: string;
  nickname?: string;
  avatarUrl?: string;
  avatarScale?: number;
}

export interface AttendanceEvent {
  id: string;
  date: string;
  time: string;
  title: string;
  season: string;
  notes?: string;
  tags?: string[];
  attendeeIds: string[]; // List of member IDs who attended
  attendeeLabels?: Record<string, string>; // memberId -> label (e.g., "遲到")
}

export interface AttendanceStats {
  memberId: string;
  name: string;
  attendedCount: number;
  totalEvents: number;
  rate: number; // 0 to 100
}
