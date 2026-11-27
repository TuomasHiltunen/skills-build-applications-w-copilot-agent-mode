import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError(400, 'Activity input is required');
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };
  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || minutes <= 0
  ) {
    throw httpError(400, 'Valid userId, teamId, type, and positive minutes are required');
  }
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw httpError(400, 'Activity references must be valid IDs');
  }

  const [user, team] = await Promise.all([
    User.findById(userId).lean(),
    Team.findById(teamId).lean(),
  ]);
  if (!user || !team) {
    throw httpError(404, 'User or team not found');
  }

  const activity = await Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
  await Team.updateOne({ _id: team._id }, { $addToSet: { members: user._id } });
  await User.updateOne({ _id: user._id }, { $set: { team: team._id } });
  return activity;
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError(400, 'Team input is required');
  }
  const { name, mascot, members } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw httpError(400, 'Team name is required');
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw httpError(400, 'Team mascot is required');
  }

  const memberIds = Array.isArray(members) ? members : [];
  if (memberIds.some((memberId) => typeof memberId !== 'string' || !mongoose.isValidObjectId(memberId))) {
    throw httpError(400, 'Team members must be valid IDs');
  }
  const uniqueMemberIds = [...new Set(memberIds as string[])];
  if (uniqueMemberIds.length > 0) {
    const existingCount = await User.countDocuments({ _id: { $in: uniqueMemberIds } });
    if (existingCount !== uniqueMemberIds.length) {
      throw httpError(404, 'One or more team members were not found');
    }
  }

  const team = await Team.create({
    name: name.trim(),
    mascot: typeof mascot === 'string' ? mascot.trim() : '',
    members: uniqueMemberIds,
  });
  if (uniqueMemberIds.length > 0) {
    await User.updateMany({ _id: { $in: uniqueMemberIds } }, { $set: { team: team._id } });
  }
  return team;
}

export async function getLeaderboard() {
  const teams = await Team.find().lean();
  const activities = await Activity.find().select('team points').lean();
  const totals = new Map<string, number>();
  for (const activity of activities) {
    const teamId = activity.team.toString();
    totals.set(teamId, (totals.get(teamId) ?? 0) + activity.points);
  }

  return teams
    .map((team) => ({
      teamName: team.name,
      totalPoints: totals.get(team._id.toString()) ?? 0,
    }))
    .sort((a, b) => b.totalPoints - a.totalPoints || a.teamName.localeCompare(b.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const normalizedEmail = decodeURIComponent(userEmail).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).lean();
  if (!user) {
    throw httpError(404, 'User not found');
  }

  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const goal = typeof user.fitnessGoal === 'string' ? user.fitnessGoal.trim().toLowerCase() : '';
  const recentType = typeof recentActivity?.type === 'string' ? recentActivity.type.trim().toLowerCase() : '';
  const focus = goal || recentType;
  const suggestions = await Workout.find({
    $or: [
      ...(focus ? [{ focus: { $regex: `^${focus}$`, $options: 'i' } }] : []),
      ...(recentType ? [{ focus: { $regex: `^${recentType}$`, $options: 'i' } }] : []),
    ],
  }).lean();

  const allWorkouts = suggestions.length > 0 ? suggestions : await Workout.find().lean();
  if (allWorkouts.length === 0) return [];
  const first = allWorkouts[0];
  return [{
    ...first,
    reason: recentType
      ? `Matches your ${recentType} activity${goal ? ` and ${goal} fitness goal` : ''}.`
      : `Matches your ${goal || focus} fitness goal.`,
  }];
}

export { User };
