import { existsSync, readFileSync } from 'node:fs';
import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  type App,
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from 'firebase-admin/app';
import { type DecodedIdToken, getAuth } from 'firebase-admin/auth';

@Injectable()
export class FirebaseService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseService.name);
  private firebaseApp: App | null = null;

  onModuleInit() {
    this.firebaseApp = this.inicializarApp();
  }

  private inicializarApp(): App | null {
    const existentes = getApps();
    if (existentes.length > 0) {
      return existentes[0];
    }

    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (serviceAccountJson) {
      try {
        const parsed = JSON.parse(serviceAccountJson) as ServiceAccount;
        this.logger.log('Firebase Admin inicializado desde FIREBASE_SERVICE_ACCOUNT_JSON');
        return initializeApp({ credential: cert(parsed) });
      } catch (error) {
        this.logger.error('Error al parsear FIREBASE_SERVICE_ACCOUNT_JSON', error);
      }
    }

    const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (serviceAccountPath && existsSync(serviceAccountPath)) {
      try {
        const raw = readFileSync(serviceAccountPath, 'utf8');
        const parsed = JSON.parse(raw) as ServiceAccount;
        this.logger.log(`Firebase Admin inicializado desde archivo ${serviceAccountPath}`);
        return initializeApp({ credential: cert(parsed) });
      } catch (error) {
        this.logger.error(`Error al leer credenciales Firebase en ${serviceAccountPath}`, error);
      }
    }

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (projectId && clientEmail && privateKey) {
      this.logger.log('Firebase Admin inicializado con variables FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY');
      return initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      this.logger.log('Firebase Admin inicializado con GOOGLE_APPLICATION_CREDENTIALS');
      return initializeApp({
        credential: applicationDefault(),
        ...(projectId ? { projectId } : {}),
      });
    }

    if (projectId) {
      this.logger.warn(
        'Firebase Admin inicializado solo con FIREBASE_PROJECT_ID (sin credenciales de cuenta de servicio)',
      );
      return initializeApp({ projectId });
    }

    this.logger.warn(
      'Firebase Admin no está configurado. Definí FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL y FIREBASE_PRIVATE_KEY (o FIREBASE_SERVICE_ACCOUNT_JSON / FIREBASE_SERVICE_ACCOUNT_PATH) en .env',
    );
    return null;
  }

  estaConfigurado(): boolean {
    return this.firebaseApp !== null;
  }

  private obtenerAuth() {
    if (!this.firebaseApp) {
      this.firebaseApp = this.inicializarApp();
    }
    if (!this.firebaseApp) {
      throw new ServiceUnavailableException(
        'Firebase Auth no está configurado en el servidor. Revisá las variables FIREBASE_* en el archivo .env del backend.',
      );
    }
    return getAuth(this.firebaseApp);
  }

  private esErrorFirebaseCode(error: unknown, code: string): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === code
    );
  }

  async verifyIdToken(idToken: string): Promise<DecodedIdToken> {
    return this.obtenerAuth().verifyIdToken(idToken, true);
  }

  async asegurarUsuarioConContrasenia(datos: {
    uid?: string | null;
    email: string;
    password: string;
    displayName?: string;
    revocarTokens?: boolean;
  }): Promise<string> {
    const fbAuth = this.obtenerAuth();
    const emailNormalizado = datos.email.trim().toLowerCase();

    try {
      let fbUser = null;
      if (datos.uid) {
        try {
          fbUser = await fbAuth.getUser(datos.uid);
        } catch (err) {
          if (!this.esErrorFirebaseCode(err, 'auth/user-not-found')) {
            throw err;
          }
        }
      }

      if (!fbUser) {
        try {
          fbUser = await fbAuth.getUserByEmail(emailNormalizado);
        } catch (err) {
          if (!this.esErrorFirebaseCode(err, 'auth/user-not-found')) {
            throw err;
          }
        }
      }

      if (fbUser) {
        await fbAuth.updateUser(fbUser.uid, {
          email: emailNormalizado,
          password: datos.password,
          ...(datos.displayName ? { displayName: datos.displayName } : {}),
          disabled: false,
        });
        if (datos.revocarTokens) {
          await fbAuth.revokeRefreshTokens(fbUser.uid);
        }
        return fbUser.uid;
      }

      const creado = await fbAuth.createUser({
        email: emailNormalizado,
        password: datos.password,
        ...(datos.displayName ? { displayName: datos.displayName } : {}),
      });
      return creado.uid;
    } catch (error) {
      if (this.esErrorFirebaseCode(error, 'auth/configuration-not-found')) {
        throw new ServiceUnavailableException(
          'Firebase Authentication aún no está habilitado en Firebase Console para este proyecto.',
        );
      }
      throw error;
    }
  }

  async actualizarPerfilEnFirebase(datos: {
    uid: string;
    email?: string;
    displayName?: string;
  }): Promise<void> {
    if (!this.estaConfigurado()) return;
    try {
      const fbAuth = this.obtenerAuth();
      await fbAuth.updateUser(datos.uid, {
        ...(datos.email ? { email: datos.email.trim().toLowerCase() } : {}),
        ...(datos.displayName ? { displayName: datos.displayName } : {}),
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo actualizar el perfil en Firebase para uid ${datos.uid}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async deshabilitarUsuario(uid: string): Promise<void> {
    if (!this.estaConfigurado()) return;
    try {
      const fbAuth = this.obtenerAuth();
      await fbAuth.updateUser(uid, { disabled: true });
      await fbAuth.revokeRefreshTokens(uid);
    } catch (error) {
      this.logger.warn(
        `No se pudo deshabilitar usuario en Firebase para uid ${uid}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
