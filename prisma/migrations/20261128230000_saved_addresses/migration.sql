CREATE TABLE "saved_addresses" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" VARCHAR(40) NOT NULL,
    "recipientName" VARCHAR(100),
    "recipientPhone" VARCHAR(20),
    "addressLine" VARCHAR(500) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "deliveryArea" VARCHAR(20) NOT NULL DEFAULT 'inside',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "saved_addresses_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "saved_addresses_userId_isDefault_idx"
ON "saved_addresses"("userId", "isDefault");

ALTER TABLE "saved_addresses"
ADD CONSTRAINT "saved_addresses_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
