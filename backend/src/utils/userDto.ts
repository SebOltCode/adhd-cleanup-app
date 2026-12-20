import { User } from "../models/User";

export const toUserDto = (user: User) => ({
  id: user.id,
  email: user.isGuest ? null : user.email,
  displayName: user.displayName,
  level: user.level,
  experience: user.experience,
  streak: user.streak,
  isGuest: user.isGuest,
});
