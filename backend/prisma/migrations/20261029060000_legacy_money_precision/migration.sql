BEGIN;
-- Refuse silent rounding of legacy prices and compatibility commission fields.
DO $$
DECLARE pair text[]; unsafe boolean;
BEGIN
  FOREACH pair SLICE 1 IN ARRAY ARRAY[['UniversityCommission','amount'],['Application','commissionAmount'],['LOE','tuitionPerYear']] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE %I::text IN (''NaN'',''Infinity'',''-Infinity'') OR abs(%I) >= 1000000000000 OR abs(%I::numeric - round(%I::numeric,2)) > 0.000001)', pair[1],pair[2],pair[2],pair[2],pair[2]) INTO unsafe;
    IF unsafe THEN RAISE EXCEPTION 'Reconcile %.% before decimal conversion',pair[1],pair[2]; END IF;
  END LOOP;
END $$;
ALTER TABLE "UniversityCommission" ALTER COLUMN "amount" TYPE DECIMAL(14,2);
ALTER TABLE "Application" ALTER COLUMN "commissionAmount" TYPE DECIMAL(14,2);
ALTER TABLE "LOE" ALTER COLUMN "tuitionPerYear" TYPE DECIMAL(14,2);
COMMIT;
