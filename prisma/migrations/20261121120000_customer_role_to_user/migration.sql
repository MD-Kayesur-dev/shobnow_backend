-- Rename the customer role to the more general user role.
ALTER TYPE "UserRole" RENAME VALUE 'CUSTOMER' TO 'USER';
