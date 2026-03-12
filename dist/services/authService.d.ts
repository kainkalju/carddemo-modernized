import { AuthPayload, LoginRequest, LoginResponse } from '../types';
export declare function login(req: LoginRequest): Promise<LoginResponse>;
export declare function verifyToken(token: string): AuthPayload;
export declare function createUser(userId: string, firstName: string, lastName: string, password: string, userType: 'A' | 'U'): Promise<void>;
export declare function changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void>;
export declare function hashValue(value: string): string;
export declare function encryptField(plaintext: string): string;
export declare function decryptField(ciphertext: string): string;
//# sourceMappingURL=authService.d.ts.map