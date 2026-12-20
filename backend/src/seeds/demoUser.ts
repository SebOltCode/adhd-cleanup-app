import bcrypt from "bcryptjs";
import { AppDataSource } from "../data-source";
import { User } from "../models/User";
import { seedDefaultContentForUser } from "./defaultData";

// Fester Test-Account für die Entwicklung – wird in Produktion nicht angelegt.
export const DEMO_USER = {
  email: "admin@test.de",
  password: "admin123",
  displayName: "Admin",
};

export const ensureDemoUser = async () => {
  const userRepository = AppDataSource.getRepository(User);
  const existing = await userRepository.findOne({
    where: { email: DEMO_USER.email },
  });
  if (existing) {
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_USER.password, 10);
  await AppDataSource.transaction(async (manager) => {
    const user = await manager.save(
      User,
      manager.create(User, {
        email: DEMO_USER.email,
        passwordHash,
        displayName: DEMO_USER.displayName,
      }),
    );
    await seedDefaultContentForUser(manager, user);
  });
  console.log(
    `👤 Test-Account angelegt: ${DEMO_USER.email} / ${DEMO_USER.password}`,
  );
};
