import pool from '../db/pool';

// ============================================================
// Customer Service
// Replaces read-only customer data embedded in COACTVWC
// CVCUS01Y → customers table (500 bytes)
//
// Endpoints:
//   GET  /api/customers/:customerId
//   GET  /api/customers/by-account/:accountId  (via card_xref join)
//   PUT  /api/customers/:customerId
// ============================================================

export interface Customer {
  id:                number;
  customerId:        string;
  firstName:         string;
  middleName?:       string;
  lastName:          string;
  addrLine1?:        string;
  addrLine2?:        string;
  addrLine3?:        string;
  addrStateCode?:    string;
  addrCountryCode?:  string;
  addrZip?:          string;
  phoneNum1?:        string;
  phoneNum2?:        string;
  dateOfBirth?:      string;   // YYYY-MM-DD (never expose SSN/govtId)
  eftAccountId?:     string;
  primaryCardholder: string;
  ficoCreditScore?:  number;
  createdAt:         Date;
  updatedAt:         Date;
}

function rowToCustomer(row: Record<string, any>): Customer {
  return {
    id:               Number(row.id),
    customerId:       String(row.customer_id),
    firstName:        row.first_name,
    middleName:       row.middle_name  || undefined,
    lastName:         row.last_name,
    addrLine1:        row.addr_line1   || undefined,
    addrLine2:        row.addr_line2   || undefined,
    addrLine3:        row.addr_line3   || undefined,
    addrStateCode:    row.addr_state_code    || undefined,
    addrCountryCode:  row.addr_country_code  || undefined,
    addrZip:          row.addr_zip     || undefined,
    phoneNum1:        row.phone_num1   || undefined,
    phoneNum2:        row.phone_num2   || undefined,
    dateOfBirth:      row.date_of_birth
      ? new Date(row.date_of_birth).toISOString().slice(0, 10)
      : undefined,
    eftAccountId:     row.eft_account_id     || undefined,
    primaryCardholder: row.primary_cardholder,
    ficoCreditScore:  row.fico_credit_score  ?? undefined,
    createdAt:        new Date(row.created_at),
    updatedAt:        new Date(row.updated_at),
  };
}

// Replaces customer section of COACTVWC (CICS CAVW)
export async function getCustomer(customerId: string): Promise<Customer | null> {
  const res = await pool.query(
    'SELECT * FROM customers WHERE customer_id = $1',
    [customerId],
  );
  return res.rows[0] ? rowToCustomer(res.rows[0]) : null;
}

// Look up customer via card_xref → account join (mirrors COACTVWC XREF read)
export async function getCustomerByAccountId(accountId: string): Promise<Customer | null> {
  const res = await pool.query(
    `SELECT c.* FROM customers c
     JOIN card_xref x ON x.customer_id = c.customer_id
     WHERE x.account_id = $1
     LIMIT 1`,
    [accountId],
  );
  return res.rows[0] ? rowToCustomer(res.rows[0]) : null;
}

export interface UpdateCustomerData {
  firstName?:       string;
  middleName?:      string;
  lastName?:        string;
  addrLine1?:       string;
  addrLine2?:       string;
  addrLine3?:       string;
  addrStateCode?:   string;
  addrCountryCode?: string;
  addrZip?:         string;
  phoneNum1?:       string;
  phoneNum2?:       string;
  eftAccountId?:    string;
  ficoCreditScore?: number;
}

// Replaces COACTUPC partial — customer editable fields
export async function updateCustomer(
  customerId: string,
  data: UpdateCustomerData,
): Promise<Customer | null> {
  const cols: string[] = [];
  const params: any[]  = [];

  const map: Record<string, keyof UpdateCustomerData> = {
    first_name:       'firstName',
    middle_name:      'middleName',
    last_name:        'lastName',
    addr_line1:       'addrLine1',
    addr_line2:       'addrLine2',
    addr_line3:       'addrLine3',
    addr_state_code:  'addrStateCode',
    addr_country_code:'addrCountryCode',
    addr_zip:         'addrZip',
    phone_num1:       'phoneNum1',
    phone_num2:       'phoneNum2',
    eft_account_id:   'eftAccountId',
    fico_credit_score:'ficoCreditScore',
  };

  for (const [col, key] of Object.entries(map)) {
    if (data[key] !== undefined) {
      params.push(data[key]);
      cols.push(`${col} = $${params.length}`);
    }
  }

  if (cols.length === 0) return getCustomer(customerId);

  params.push(new Date());
  cols.push(`updated_at = $${params.length}`);
  params.push(customerId);

  const res = await pool.query(
    `UPDATE customers SET ${cols.join(', ')}
     WHERE customer_id = $${params.length}
     RETURNING *`,
    params,
  );
  return res.rows[0] ? rowToCustomer(res.rows[0]) : null;
}
