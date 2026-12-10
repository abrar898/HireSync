import { PassportStatic } from 'passport';
import { Strategy as JwtStrategy, ExtractJwt, StrategyOptions } from 'passport-jwt';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as GitHubStrategy, Profile as GitHubProfile } from 'passport-github2';
import { config } from './index.js';
import { User, IUser } from '../models/User.js';
import { logger } from '../utils/logger.js';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  orgId?: string;
  iat: number;
  exp: number;
}

export function configurePassport(passport: PassportStatic): void {
  // JWT Strategy
  const jwtOptions: StrategyOptions = {
    jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
    secretOrKey: config.jwtSecret,
  };

  passport.use(
    new JwtStrategy(jwtOptions, async (payload: JwtPayload, done) => {
      try {
        const user = await User.findById(payload.sub).select('-password');
        if (!user) {
          return done(null, false);
        }
        return done(null, user);
      } catch (error) {
        logger.error('JWT Strategy error:', error);
        return done(error, false);
      }
    })
  );

  // Google OAuth Strategy
  if (config.googleClientId && config.googleClientSecret) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: config.googleClientId,
          clientSecret: config.googleClientSecret,
          callbackURL: '/api/v1/auth/google/callback',
          scope: ['profile', 'email'],
        },
        async (_accessToken, _refreshToken, profile, done) => {
          try {
            let user = await User.findOne({ googleId: profile.id });

            if (!user) {
              user = await User.findOne({ email: profile.emails?.[0]?.value });
              if (user) {
                user.googleId = profile.id;
                await user.save();
              } else {
                user = await User.create({
                  googleId: profile.id,
                  email: profile.emails?.[0]?.value,
                  name: profile.displayName,
                  avatarUrl: profile.photos?.[0]?.value,
                  emailVerified: true,
                });
              }
            }

            return done(null, user);
          } catch (error) {
            logger.error('Google OAuth error:', error);
            return done(error as Error, undefined);
          }
        }
      )
    );
  }

  // GitHub OAuth Strategy
  if (config.githubClientId && config.githubClientSecret) {
    passport.use(
      new GitHubStrategy(
        {
          clientID: config.githubClientId,
          clientSecret: config.githubClientSecret,
          callbackURL: '/api/v1/auth/github/callback',
          scope: ['user:email'],
        },
        async (
          _accessToken: string,
          _refreshToken: string,
          profile: GitHubProfile,
          done: (error: Error | null, user?: IUser) => void
        ) => {
          try {
            let user = await User.findOne({ githubId: profile.id });

            if (!user) {
              const email = profile.emails?.[0]?.value;
              if (email) {
                user = await User.findOne({ email });
              }

              if (user) {
                user.githubId = profile.id;
                await user.save();
              } else {
                user = await User.create({
                  githubId: profile.id,
                  email: email,
                  name: profile.displayName || profile.username,
                  avatarUrl: profile.photos?.[0]?.value,
                  emailVerified: !!email,
                });
              }
            }

            return done(null, user);
          } catch (error) {
            logger.error('GitHub OAuth error:', error);
            return done(error as Error, undefined);
          }
        }
      )
    );
  }

  // Serialize/Deserialize (for session-based auth if needed)
  passport.serializeUser((user, done) => {
    done(null, (user as IUser)._id);
  });

  passport.deserializeUser(async (id: string, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (error) {
      done(error, null);
    }
  });
}
