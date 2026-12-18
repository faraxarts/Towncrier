const User = require("../models/user");
const AcademyEnrollment = require("../models/AcademyEnrollment");

async function getNotificationFilterForUser(userId, isAdmin = false) {
  if (isAdmin) {
    return { isPublished: true };
  }

  const user = await User.findById(userId)
    .select("createdAt")
    .lean();

  if (!user || !user.createdAt) {
    return {
      _id: { $in: [] },
    };
  }

  const registrationDate = new Date(user.createdAt);

  const audienceFilters = [
    {
      audience: "all",
      createdAt: { $gte: registrationDate },
    },
  ];

  const enrollments = await AcademyEnrollment.find({
    user: userId,
    status: "active",
  })
    .select("academy joinedAt createdAt")
    .lean();

  for (const enrollment of enrollments) {
    if (!enrollment.academy) {
      continue;
    }

    const enrollmentDate = new Date(
      enrollment.joinedAt ||
      enrollment.createdAt ||
      registrationDate
    );

    const eligibleFrom = new Date(
      Math.max(
        registrationDate.getTime(),
        enrollmentDate.getTime()
      )
    );

    audienceFilters.push({
      audience: "academy",
      academy: enrollment.academy,
      createdAt: { $gte: eligibleFrom },
    });
  }

  return {
    isPublished: true,
    $or: audienceFilters,
  };
}

module.exports = {
  getNotificationFilterForUser,
};